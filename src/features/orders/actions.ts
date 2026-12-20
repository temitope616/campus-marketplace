"use server";

import { revalidatePath, updateTag } from "next/cache";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { blocks, cartItems, conversations, messages, products, profiles, transactions, wallets } from "@/db/schema";
import { notify, writeAudit, type Tx } from "@/lib/audit";
import { cartLines, computeOrderFees, type OrderFees } from "@/lib/fees";
import { formatKobo } from "@/lib/money";
import { checkPin } from "@/lib/pin";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";
import { readSettings } from "@/features/settings/queries";
import { InsufficientFundsError, moveMoney } from "@/features/wallet/ledger";
import { refundOrder, releaseOrder } from "./service";

type Result = { ok: true; message?: string; orderId?: string } | { ok: false; error: string; topUpKobo?: number; needsPin?: boolean };

const deliverySchema = {
  delivery: z.enum(["meetup", "chowdeck"]),
  address: z.string().trim().max(300).optional().default(""),
  phone: z.string().trim().max(20).optional().default(""),
  pin: z.string().max(10).optional().default(""),
};

const checkoutSchema = z.object({
  productId: z.uuid(),
  quantity: z.coerce.number().int().min(1).max(999).default(1),
  offerId: z.union([z.uuid(), z.literal("")]).optional().default(""),
  ...deliverySchema,
});

const cartCheckoutSchema = z.object(deliverySchema);

class OrderProblem extends Error {}

/** The unit price this buyer pays: the listing price, or an offer the seller accepted. */
async function priceFor(buyerId: string, productId: string, listPrice: number, offerId: string) {
  if (!offerId) return listPrice;
  const [offer] = await db
    .select({ amount: messages.offerAmount })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(
      and(
        eq(messages.id, offerId),
        eq(messages.kind, "offer"),
        eq(messages.offerStatus, "accepted"),
        eq(messages.senderId, buyerId),
        eq(conversations.buyerId, buyerId),
        eq(conversations.productId, productId)
      )
    );
  return offer?.amount ?? listPrice;
}

type Delivery = { delivery: "meetup" | "chowdeck"; address: string; phone: string };
type Buyer = { id: string; emailVerified: boolean };

/** Shared checks for every purchase. Fills in the saved address/phone for delivery. */
async function prepare(me: Buyer, d: Delivery & { pin: string }): Promise<{ ok: false; error: string } | { ok: true; settings: Awaited<ReturnType<typeof readSettings>> }> {
  if (!me.emailVerified) return { ok: false, error: "Confirm your email first." };
  if (d.delivery === "chowdeck" && (!d.address || !d.phone)) {
    const [p] = await db.select({ address: profiles.address, whatsapp: profiles.whatsappNumber, phone: profiles.phone }).from(profiles).where(eq(profiles.userId, me.id));
    d.address ||= p?.address ?? "";
    d.phone ||= p?.whatsapp ?? p?.phone ?? "";
  }
  if (d.delivery === "chowdeck" && (d.address.length < 8 || !/^(?:\+?234|0)[789][01]\d{8}$/.test(d.phone.replace(/\s/g, "")))) {
    return { ok: false, error: "Enter a delivery address and a valid phone number for the rider." };
  }
  const settings = await readSettings();
  if (!settings.marketplacePaymentsEnabled) return { ok: false, error: "Secure payments are currently turned off." };
  if (!(await consumeRateLimit(`order:${me.id}`, 10, 60 * 60))) return { ok: false, error: "Too many attempts. Try again later." };
  return { ok: true, settings };
}

async function isBlocked(a: string, b: string) {
  const [row] = await db
    .select({ x: blocks.blockerId })
    .from(blocks)
    .where(or(and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)), and(eq(blocks.blockerId, b), eq(blocks.blockedId, a))));
  return Boolean(row);
}

type Line = { productId: string; sellerId: string; title: string; quantity: number; fees: OrderFees };

/**
 * Inside one DB transaction: lock the listing, check there are enough pieces, take them out of
 * stock, move the buyer's money into escrow and tell the seller. Throws OrderProblem if the item
 * is gone or has too few pieces left, which rolls back the whole purchase (cart included).
 */
async function placeOrder(tx: Tx, buyerId: string, line: Line, d: Delivery) {
  const [locked] = await tx.execute<{ status: string; quantity: number }>(sql`SELECT status, quantity FROM products WHERE id = ${line.productId} AND deleted_at IS NULL FOR UPDATE`);
  if (!locked || locked.status !== "active" || locked.quantity < 1) throw new OrderProblem(`"${line.title}" is no longer available.`);
  if (locked.quantity < line.quantity) throw new OrderProblem(`Only ${locked.quantity} piece${locked.quantity === 1 ? "" : "s"} of "${line.title}" left. Reduce the quantity.`);

  const { fees } = line;
  const [order] = await tx
    .insert(transactions)
    .values({
      productId: line.productId,
      buyerId,
      sellerId: line.sellerId,
      quantity: line.quantity,
      amountKobo: fees.totalKobo,
      itemAmountKobo: fees.itemKobo,
      deliveryMethod: d.delivery,
      deliveryBaseKobo: fees.deliveryBaseKobo,
      deliveryEarningKobo: fees.deliveryEarningKobo,
      commissionKobo: fees.commissionKobo,
      sellerPayoutKobo: fees.sellerPayoutKobo,
      deliveryAddress: d.delivery === "chowdeck" ? d.address : null,
      deliveryPhone: d.delivery === "chowdeck" ? d.phone : null,
      status: "paid",
      // The auto-release clock only starts once the seller says the package is on its way.
      autoReleaseAt: null,
    })
    .returning({ id: transactions.id });

  const qtyText = line.quantity > 1 ? `${line.quantity} × ` : "";
  await moveMoney(tx, { userId: buyerId, amountKobo: -fees.totalKobo, type: "purchase", description: `Paid into escrow: ${qtyText}${line.title}`, transactionId: order.id });
  // Take the pieces out of stock. When none are left, the listing shows as sold.
  const left = locked.quantity - line.quantity;
  await tx
    .update(products)
    .set({ quantity: left, ...(left === 0 ? { status: "sold" as const, soldAt: new Date() } : {}) })
    .where(eq(products.id, line.productId));

  const [conv] = await tx
    .insert(conversations)
    .values({ productId: line.productId, buyerId, sellerId: line.sellerId })
    .onConflictDoUpdate({ target: [conversations.productId, conversations.buyerId], set: { lastMessageAt: new Date() } })
    .returning({ id: conversations.id });
  await tx.insert(messages).values({
    conversationId: conv.id,
    senderId: buyerId,
    kind: "system",
    body: `Paid ${formatKobo(fees.totalKobo)} securely for ${line.quantity} piece${line.quantity === 1 ? "" : "s"}. The money is held by CampusCycle. Seller: tap "I've sent the package out" once it's on its way; the buyer then confirms receipt to release payment.${d.delivery === "chowdeck" ? ` Delivery: Chowdeck rider to ${d.address}.` : " Delivery: meet on Ojo campus."}`,
  });
  await notify(tx, line.sellerId, {
    type: "system",
    title: `New order: ${qtyText}"${line.title}"`,
    body: `${formatKobo(fees.itemKobo)} is held safely. ${d.delivery === "chowdeck" ? "Book a Chowdeck rider to the buyer's address" : "Arrange a meetup with the buyer in chat"}, then tap "I've sent the package out".`,
    link: "/dashboard/orders?tab=selling",
  });
  return order.id;
}

function problemResult(error: unknown): Result {
  if (error instanceof InsufficientFundsError) return { ok: false, error: "Your wallet balance isn't enough." };
  if (error instanceof OrderProblem) return { ok: false, error: error.message };
  throw error;
}

/** "Buy now" for one listing (any quantity). */
export async function createOrderAction(input: z.input<typeof checkoutSchema>): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const me = guard.user;

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the quantity and delivery details." };
  const data = parsed.data;
  const ready = await prepare(me, data);
  if (!ready.ok) return ready;

  const [product] = await db
    .select({ id: products.id, sellerId: products.sellerId, title: products.title, price: products.price, status: products.status, quantity: products.quantity })
    .from(products)
    .where(and(eq(products.id, data.productId), isNull(products.deletedAt)));
  if (!product || product.status !== "active" || product.quantity < 1) return { ok: false, error: "This item is no longer available." };
  if (product.sellerId === me.id) return { ok: false, error: "You can't buy your own listing." };
  if (data.quantity > product.quantity) return { ok: false, error: `Only ${product.quantity} available.` };
  if (await isBlocked(me.id, product.sellerId)) return { ok: false, error: "You can't buy from this seller." };

  const unitNaira = await priceFor(me.id, product.id, product.price, data.offerId);
  const fees = computeOrderFees(unitNaira * 100 * data.quantity, data.delivery === "chowdeck", ready.settings);

  const [wallet] = await db.select({ balance: wallets.balanceKobo }).from(wallets).where(eq(wallets.userId, me.id));
  const balance = wallet?.balance ?? 0;
  if (balance < fees.totalKobo) {
    return { ok: false, error: `Top up ${formatKobo(fees.totalKobo - balance)} to complete this purchase.`, topUpKobo: fees.totalKobo - balance };
  }
  // Transaction PIN must be correct before money leaves the wallet.
  const pin = await checkPin(me.id, data.pin);
  if (!pin.ok) return { ok: false, error: pin.error, needsPin: pin.needsPin };

  try {
    const orderId = await db.transaction(async (tx) => {
      const id = await placeOrder(tx, me.id, { productId: product.id, sellerId: product.sellerId, title: product.title, quantity: data.quantity, fees }, data);
      await tx.delete(cartItems).where(and(eq(cartItems.userId, me.id), eq(cartItems.productId, product.id)));
      return id;
    });
    updateTag("listings");
    revalidatePath("/dashboard/orders");
    return { ok: true, orderId, message: "Payment successful. The seller has been notified." };
  } catch (error) {
    return problemResult(error);
  }
}

/**
 * Pay for everything in the cart at once, from the wallet. One order per listing (each seller is
 * paid separately when their buyer confirms). With delivery, the fee is charged once per seller.
 * All-or-nothing: if any item is unavailable, nothing is charged.
 */
export async function checkoutCartAction(input: z.input<typeof cartCheckoutSchema>): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const me = guard.user;
  const parsed = cartCheckoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the delivery details." };
  const data = parsed.data;
  const ready = await prepare(me, data);
  if (!ready.ok) return ready;

  const rows = await db
    .select({ productId: cartItems.productId, quantity: cartItems.quantity, sellerId: products.sellerId, title: products.title, price: products.price, status: products.status, stock: products.quantity, deletedAt: products.deletedAt })
    .from(cartItems)
    .innerJoin(products, eq(products.id, cartItems.productId))
    .where(eq(cartItems.userId, me.id))
    .orderBy(cartItems.createdAt);
  if (rows.length === 0) return { ok: false, error: "Your cart is empty." };
  for (const r of rows) {
    if (r.deletedAt || r.status !== "active" || r.stock < 1) return { ok: false, error: `"${r.title}" is no longer available. Remove it from your cart.` };
    if (r.quantity > r.stock) return { ok: false, error: `Only ${r.stock} of "${r.title}" left. Reduce the quantity in your cart.` };
    if (r.sellerId === me.id) return { ok: false, error: `"${r.title}" is your own listing. Remove it from your cart.` };
    if (await isBlocked(me.id, r.sellerId)) return { ok: false, error: `You can't buy "${r.title}" from this seller.` };
  }

  const lines = cartLines(rows, data.delivery === "chowdeck", ready.settings);
  const totalKobo = lines.reduce((sum, l) => sum + l.fees.totalKobo, 0);

  const [wallet] = await db.select({ balance: wallets.balanceKobo }).from(wallets).where(eq(wallets.userId, me.id));
  const balance = wallet?.balance ?? 0;
  if (balance < totalKobo) return { ok: false, error: `Top up ${formatKobo(totalKobo - balance)} to pay for your cart.`, topUpKobo: totalKobo - balance };
  const pin = await checkPin(me.id, data.pin);
  if (!pin.ok) return { ok: false, error: pin.error, needsPin: pin.needsPin };

  try {
    await db.transaction(async (tx) => {
      for (const line of lines) await placeOrder(tx, me.id, line, data);
      await tx.delete(cartItems).where(eq(cartItems.userId, me.id));
    });
    updateTag("listings");
    revalidatePath("/dashboard/orders");
    revalidatePath("/cart");
    return { ok: true, message: `Paid ${formatKobo(totalKobo)} for ${lines.length} item${lines.length === 1 ? "" : "s"}. The sellers have been notified.` };
  } catch (error) {
    return problemResult(error);
  }
}

async function loadOrder(orderId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const [o] = await db.select().from(transactions).where(eq(transactions.id, orderId));
  return o ?? null;
}

export async function markDeliveredAction(orderId: string): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const o = await loadOrder(orderId);
  if (!o || o.sellerId !== guard.user.id || o.status !== "paid") return { ok: false, error: "Order not found." };
  if (o.sellerMarkedDeliveredAt) return { ok: false, error: "You already marked this package as sent." };
  const settings = await readSettings();
  await db.transaction(async (tx) => {
    // From now on the buyer can confirm receipt. If they never respond, payment is released
    // automatically after the set number of days (the clock starts only now).
    await tx
      .update(transactions)
      .set({ sellerMarkedDeliveredAt: new Date(), autoReleaseAt: new Date(Date.now() + settings.autoReleaseDays * 86_400_000) })
      .where(and(eq(transactions.id, o.id), eq(transactions.status, "paid"), isNull(transactions.sellerMarkedDeliveredAt)));
    if (o.buyerId)
      await notify(tx, o.buyerId, {
        type: "system",
        title: o.deliveryMethod === "chowdeck" ? "Your package is on its way" : "The seller has handed over your item",
        body: 'When you have it and it\'s as described, tap "I\'ve received it" to release payment to the seller.',
        link: "/dashboard/orders",
      });
  });
  revalidatePath("/dashboard/orders");
  return { ok: true, message: "Marked as sent. The buyer will confirm when it arrives." };
}

export async function confirmReceivedAction(orderId: string): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const o = await loadOrder(orderId);
  if (!o || o.buyerId !== guard.user.id || o.status !== "paid") return { ok: false, error: "This order can't be confirmed." };
  // Receipt can only be confirmed after the seller says the package was sent out.
  if (!o.sellerMarkedDeliveredAt) return { ok: false, error: "The seller hasn't sent this package out yet. You can confirm once they do." };
  const done = await releaseOrder(o.id, "buyer_confirmed");
  revalidatePath("/dashboard/orders");
  return done ? { ok: true, message: "Thanks! Payment released to the seller." } : { ok: false, error: "This order was already settled." };
}

export async function openDisputeAction(orderId: string, reason: string): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const text = reason.trim();
  if (text.length < 10) return { ok: false, error: "Describe the problem (at least 10 characters)." };
  const o = await loadOrder(orderId);
  if (!o || o.buyerId !== guard.user.id || o.status !== "paid") return { ok: false, error: "This order can't be disputed." };
  await db.transaction(async (tx) => {
    await tx.update(transactions).set({ status: "disputed", disputeReason: text.slice(0, 1000), disputeOpenedAt: new Date() }).where(and(eq(transactions.id, o.id), eq(transactions.status, "paid")));
    if (o.sellerId) await notify(tx, o.sellerId, { type: "system", title: "The buyer reported a problem", body: "Payment is on hold while CampusCycle reviews it.", link: "/dashboard/orders?tab=selling" });
  });
  revalidatePath("/dashboard/orders");
  return { ok: true, message: "Problem reported. The money stays on hold while our team reviews it." };
}

export async function sellerCancelOrderAction(orderId: string): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const o = await loadOrder(orderId);
  if (!o || o.sellerId !== guard.user.id || o.status !== "paid") return { ok: false, error: "This order can't be cancelled." };
  const done = await refundOrder(o.id, "seller");
  revalidatePath("/dashboard/orders");
  return done ? { ok: true, message: "Order cancelled and the buyer refunded." } : { ok: false, error: "Already settled." };
}

/** Admin decision on a disputed order. */
export async function resolveDisputeAction(orderId: string, outcome: "release" | "refund", note: string): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (note.trim().length < 5) return { ok: false, error: "Add a short note explaining the decision." };
  const o = await loadOrder(orderId);
  if (!o || !["paid", "disputed"].includes(o.status)) return { ok: false, error: "This order is already settled." };
  const done = outcome === "release" ? await releaseOrder(o.id, "admin", note) : await refundOrder(o.id, "admin", note);
  if (done) {
    await db.transaction(async (tx) => {
      await writeAudit(tx, guard.user, { action: outcome === "release" ? "order.release" : "order.refund", targetTable: "transactions", targetId: o.id, before: { status: o.status }, after: { status: outcome === "release" ? "completed" : "refunded" }, reason: note });
    });
  }
  revalidatePath("/admin/orders");
  return done ? { ok: true, message: outcome === "release" ? "Payment released to the seller." : "Buyer refunded." } : { ok: false, error: "Already settled." };
}
