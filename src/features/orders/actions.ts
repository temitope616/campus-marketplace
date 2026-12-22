"use server";

import { revalidatePath, updateTag } from "next/cache";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { blocks, cartItems, categories, conversations, deliveries, messages, products, profiles, transactions, wallets } from "@/db/schema";
import { notify, writeAudit, type Tx } from "@/lib/audit";
import { cartLines, computeOrderFees, type OrderFees } from "@/lib/fees";
import { formatKobo } from "@/lib/money";
import { checkPin } from "@/lib/pin";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";
import { readSettings } from "@/features/settings/queries";
import { cancelRiderAtChowdeck, closeDelivery, insertDelivery, quoteForSeller, sellerCancelDeliveryOrder, type DropOff } from "@/features/delivery/service";
import { SELLER_REQUEST_DEADLINE_DAYS, toChowdeckPhone } from "@/lib/delivery-rules";
import { priceFor } from "./pricing";
import { InsufficientFundsError, moveMoney } from "@/features/wallet/ledger";
import { refundOrder, releaseOrder } from "./service";

type Result =
  | { ok: true; message?: string; orderId?: string }
  | { ok: false; error: string; topUpKobo?: number; needsPin?: boolean; riderKobo?: number; riderBySeller?: Record<string, number> };

const coord = (min: number, max: number) => z.number().min(min).max(max).nullable().optional().default(null);

const deliverySchema = {
  delivery: z.enum(["meetup", "chowdeck"]),
  /** Street or area Chowdeck can find, e.g. "Iba Road, Ojo". */
  area: z.string().trim().max(150).optional().default(""),
  /** Hostel, room and landmark: directions for the rider. */
  address: z.string().trim().max(300).optional().default(""),
  phone: z.string().trim().max(20).optional().default(""),
  lat: coord(-90, 90),
  lng: coord(-180, 180),
  pin: z.string().max(10).optional().default(""),
};

const checkoutSchema = z.object({
  productId: z.uuid(),
  quantity: z.coerce.number().int().min(1).max(999).default(1),
  offerId: z.union([z.uuid(), z.literal("")]).optional().default(""),
  /** The rider cost the buyer was shown. Paying fails (with the new price) if Chowdeck's price changed. */
  riderKobo: z.number().int().min(0).optional(),
  ...deliverySchema,
});

const cartCheckoutSchema = z.object({ ...deliverySchema, riderBySeller: z.record(z.string(), z.number().int().min(0)).optional() });

class OrderProblem extends Error {}

type Delivery = { delivery: "meetup" | "chowdeck"; area: string; address: string; phone: string; lat: number | null; lng: number | null };
type Buyer = { id: string; emailVerified: boolean };

const sameNumbers = (a: Record<string, number> | undefined, b: Record<string, number>) => Boolean(a) && Object.keys(b).every((k) => a?.[k] === b[k]);

/** Shared checks for every purchase. Fills in the saved delivery details for anything left empty. */
async function prepare(me: Buyer, d: Delivery & { pin: string }): Promise<{ ok: false; error: string } | { ok: true; settings: Awaited<ReturnType<typeof readSettings>> }> {
  if (!me.emailVerified) return { ok: false, error: "Confirm your email first." };
  if (d.delivery === "chowdeck") {
    const [p] = await db
      .select({ area: profiles.deliveryArea, address: profiles.address, lat: profiles.addressLat, lng: profiles.addressLng, whatsapp: profiles.whatsappNumber, phone: profiles.phone })
      .from(profiles)
      .where(eq(profiles.userId, me.id));
    d.area ||= p?.area ?? "";
    d.address ||= p?.address ?? "";
    d.phone ||= p?.whatsapp ?? p?.phone ?? "";
    // Saved GPS pin goes with the saved area only.
    if (d.lat == null && d.lng == null && p?.lat != null && p?.lng != null && d.area === (p.area ?? "")) {
      d.lat = p.lat;
      d.lng = p.lng;
    }
    if ((d.lat == null) !== (d.lng == null)) d.lat = d.lng = null;
    if (d.area.length < 3 && d.lat == null) return { ok: false, error: 'Enter the street or area for delivery (e.g. "Iba Road, Ojo"), or use your current location.' };
    if (!toChowdeckPhone(d.phone)) return { ok: false, error: "Enter a valid phone number for the rider." };
  }
  const settings = await readSettings();
  if (!settings.marketplacePaymentsEnabled) return { ok: false, error: "Secure payments are currently turned off." };
  if (!(await consumeRateLimit(`order:${me.id}`, 10, 60 * 60))) return { ok: false, error: "Too many attempts. Try again later." };
  return { ok: true, settings };
}

const dropOff = (d: Delivery): DropOff => ({ area: d.area, directions: d.address, phone: toChowdeckPhone(d.phone) ?? d.phone, lat: d.lat, lng: d.lng });

/** Remember a buyer's delivery street/area (and pin) for next time, if they had none saved. */
async function rememberArea(userId: string, d: Delivery) {
  if (d.delivery !== "chowdeck" || !d.area) return;
  await db
    .update(profiles)
    .set({ deliveryArea: d.area, ...(d.lat != null && d.lng != null ? { addressLat: d.lat, addressLng: d.lng } : {}) })
    .where(and(eq(profiles.userId, userId), isNull(profiles.deliveryArea)));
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
async function placeOrder(tx: Tx, buyerId: string, line: Line, d: Delivery, deliveryId: string | null) {
  const [locked] = await tx.execute<{ status: string; quantity: number }>(sql`SELECT status, quantity FROM products WHERE id = ${line.productId} AND deleted_at IS NULL FOR UPDATE`);
  if (!locked || locked.status !== "active" || locked.quantity < 1) throw new OrderProblem(`"${line.title}" is no longer available.`);
  if (locked.quantity < line.quantity) throw new OrderProblem(`Only ${locked.quantity} piece${locked.quantity === 1 ? "" : "s"} of "${line.title}" left. Reduce the quantity.`);

  const { fees } = line;
  const delivered = d.delivery === "chowdeck";
  const [order] = await tx
    .insert(transactions)
    .values({
      productId: line.productId,
      buyerId,
      sellerId: line.sellerId,
      quantity: line.quantity,
      amountKobo: fees.totalKobo,
      itemAmountKobo: fees.itemKobo,
      deliveryMethod: delivered ? "chowdeck_relay" : "meetup",
      deliveryBaseKobo: fees.deliveryBaseKobo,
      deliveryEarningKobo: fees.deliveryEarningKobo,
      commissionKobo: fees.commissionKobo,
      sellerPayoutKobo: fees.sellerPayoutKobo,
      deliveryAddress: delivered ? [d.area, d.address].filter(Boolean).join(" · ") : null,
      deliveryPhone: delivered ? d.phone : null,
      deliveryId,
      status: "paid",
      // The auto-release clock starts once the item is delivered (or, for meetups, handed over).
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
    body: delivered
      ? `Paid ${formatKobo(fees.totalKobo)} securely for ${line.quantity} piece${line.quantity === 1 ? "" : "s"}, with Chowdeck delivery to ${d.area}. The money is held by CampusCycle. Seller: tap "Request a rider" on your order when the item is ready; CampusCycle books and pays the rider. The seller is paid after the rider delivers it.`
      : `Paid ${formatKobo(fees.totalKobo)} securely for ${line.quantity} piece${line.quantity === 1 ? "" : "s"}. The money is held by CampusCycle. Seller: tap "I've sent the package out" once it's handed over; the buyer then confirms receipt to release payment. Delivery: meet on Ojo campus.`,
  });
  await notify(tx, line.sellerId, {
    type: "system",
    title: `New order: ${qtyText}"${line.title}"`,
    body: delivered
      ? `${formatKobo(fees.itemKobo)} is held safely. When the item is ready, tap "Request a rider" on the order (within ${SELLER_REQUEST_DEADLINE_DAYS} days, or it's cancelled). CampusCycle pays the rider.`
      : `${formatKobo(fees.itemKobo)} is held safely. Arrange a meetup with the buyer in chat, then tap "I've sent the package out".`,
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
    .select({ id: products.id, sellerId: products.sellerId, title: products.title, price: products.price, status: products.status, quantity: products.quantity, category: categories.name })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.id, data.productId), isNull(products.deletedAt)));
  if (!product || product.status !== "active" || product.quantity < 1) return { ok: false, error: "This item is no longer available." };
  if (product.sellerId === me.id) return { ok: false, error: "You can't buy your own listing." };
  if (data.quantity > product.quantity) return { ok: false, error: `Only ${product.quantity} available.` };
  if (await isBlocked(me.id, product.sellerId)) return { ok: false, error: "You can't buy from this seller." };

  const unitNaira = await priceFor(me.id, product.id, product.price, data.offerId);
  const itemKobo = unitNaira * 100 * data.quantity;
  // Delivery: a fresh Chowdeck quote. If it differs from what the buyer saw, show the new price first.
  let quote: { riderKobo: number; feeId: string } | null = null;
  if (data.delivery === "chowdeck") {
    const q = await quoteForSeller(product.sellerId, data, itemKobo);
    if (!q.ok) return { ok: false, error: q.error };
    if (data.riderKobo !== q.riderKobo) {
      const shown = computeOrderFees(itemKobo, q.riderKobo, ready.settings);
      return { ok: false, error: `Delivery now costs ${formatKobo(shown.deliveryBaseKobo + shown.deliveryEarningKobo)}. Check the new total, then pay.`, riderKobo: q.riderKobo };
    }
    quote = q;
  }
  const fees = computeOrderFees(itemKobo, quote?.riderKobo ?? 0, ready.settings);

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
      const deliveryId = quote
        ? await insertDelivery(tx, { buyerId: me.id, sellerId: product.sellerId, dropoff: dropOff(data), itemType: product.category, itemValueKobo: itemKobo, chargedKobo: fees.deliveryBaseKobo, checkoutFeeId: quote.feeId })
        : null;
      const id = await placeOrder(tx, me.id, { productId: product.id, sellerId: product.sellerId, title: product.title, quantity: data.quantity, fees }, data, deliveryId);
      await tx.delete(cartItems).where(and(eq(cartItems.userId, me.id), eq(cartItems.productId, product.id)));
      return id;
    });
    await rememberArea(me.id, data);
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
    .select({ productId: cartItems.productId, quantity: cartItems.quantity, sellerId: products.sellerId, title: products.title, price: products.price, status: products.status, stock: products.quantity, deletedAt: products.deletedAt, category: categories.name })
    .from(cartItems)
    .innerJoin(products, eq(products.id, cartItems.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(eq(cartItems.userId, me.id))
    .orderBy(cartItems.createdAt);
  if (rows.length === 0) return { ok: false, error: "Your cart is empty." };
  for (const r of rows) {
    if (r.deletedAt || r.status !== "active" || r.stock < 1) return { ok: false, error: `"${r.title}" is no longer available. Remove it from your cart.` };
    if (r.quantity > r.stock) return { ok: false, error: `Only ${r.stock} of "${r.title}" left. Reduce the quantity in your cart.` };
    if (r.sellerId === me.id) return { ok: false, error: `"${r.title}" is your own listing. Remove it from your cart.` };
    if (await isBlocked(me.id, r.sellerId)) return { ok: false, error: `You can't buy "${r.title}" from this seller.` };
  }

  // Delivery: one rider (and one fresh quote) per seller, carrying all of that seller's items.
  let quotes: Record<string, { riderKobo: number; feeId: string; itemValueKobo: number }> | null = null;
  if (data.delivery === "chowdeck") {
    const sellers = [...new Set(rows.map((r) => r.sellerId))];
    const results = await Promise.all(
      sellers.map(async (sellerId) => {
        const itemValueKobo = rows.filter((r) => r.sellerId === sellerId).reduce((sum, r) => sum + r.price * 100 * r.quantity, 0);
        return { sellerId, itemValueKobo, q: await quoteForSeller(sellerId, data, itemValueKobo) };
      })
    );
    quotes = {};
    for (const r of results) {
      if (!r.q.ok) return { ok: false, error: `"${rows.find((x) => x.sellerId === r.sellerId)?.title}": ${r.q.error}` };
      quotes[r.sellerId] = { riderKobo: r.q.riderKobo, feeId: r.q.feeId, itemValueKobo: r.itemValueKobo };
    }
    const riderBySeller = Object.fromEntries(Object.entries(quotes).map(([k, v]) => [k, v.riderKobo]));
    if (!sameNumbers(data.riderBySeller, riderBySeller)) return { ok: false, error: "Delivery prices changed. Check the new total, then pay.", riderBySeller };
  }

  const lines = cartLines(rows, quotes ? Object.fromEntries(Object.entries(quotes).map(([k, v]) => [k, v.riderKobo])) : null, ready.settings);
  const totalKobo = lines.reduce((sum, l) => sum + l.fees.totalKobo, 0);

  const [wallet] = await db.select({ balance: wallets.balanceKobo }).from(wallets).where(eq(wallets.userId, me.id));
  const balance = wallet?.balance ?? 0;
  if (balance < totalKobo) return { ok: false, error: `Top up ${formatKobo(totalKobo - balance)} to pay for your cart.`, topUpKobo: totalKobo - balance };
  const pin = await checkPin(me.id, data.pin);
  if (!pin.ok) return { ok: false, error: pin.error, needsPin: pin.needsPin };

  try {
    await db.transaction(async (tx) => {
      const deliveryBySeller = new Map<string, string>();
      if (quotes) {
        for (const [sellerId, q] of Object.entries(quotes)) {
          const first = lines.find((l) => l.sellerId === sellerId);
          const category = rows.find((r) => r.sellerId === sellerId)?.category ?? "parcel";
          deliveryBySeller.set(sellerId, await insertDelivery(tx, { buyerId: me.id, sellerId, dropoff: dropOff(data), itemType: category, itemValueKobo: q.itemValueKobo, chargedKobo: first?.fees.deliveryBaseKobo ?? q.riderKobo, checkoutFeeId: q.feeId }));
        }
      }
      for (const line of lines) await placeOrder(tx, me.id, line, data, deliveryBySeller.get(line.sellerId) ?? null);
      await tx.delete(cartItems).where(eq(cartItems.userId, me.id));
    });
    await rememberArea(me.id, data);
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
  if (o.deliveryMethod === "chowdeck_relay") return { ok: false, error: "For Chowdeck deliveries this happens automatically when the rider picks the item up." };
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
  if (o.deliveryId) {
    const [d] = await db.select({ status: deliveries.status }).from(deliveries).where(eq(deliveries.id, o.deliveryId));
    if (d?.status !== "delivered") return { ok: false, error: "You can confirm once the rider has delivered it." };
  }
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
  if (o.deliveryMethod === "chowdeck_relay" && o.deliveryId) {
    const res = await sellerCancelDeliveryOrder(o);
    revalidatePath("/dashboard/orders");
    return res.ok ? { ok: true, message: res.message } : { ok: false, error: res.error };
  }
  const done = await refundOrder(o.id, "seller");
  revalidatePath("/dashboard/orders");
  return done ? { ok: true, message: "Order cancelled and the buyer refunded." } : { ok: false, error: "Already settled." };
}

/**
 * Admin decision on a disputed order. "refund_item" refunds the item but keeps the delivery fee
 * (the buyer caused a failed delivery, and the rider was already paid).
 */
export async function resolveDisputeAction(orderId: string, outcome: "release" | "refund" | "refund_item", note: string): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (note.trim().length < 5) return { ok: false, error: "Add a short note explaining the decision." };
  const o = await loadOrder(orderId);
  if (!o || !["paid", "disputed"].includes(o.status)) return { ok: false, error: "This order is already settled." };
  if (outcome === "refund_item" && o.deliveryBaseKobo + o.deliveryEarningKobo === 0) return { ok: false, error: "This order has no delivery fee to keep. Use a full refund." };
  // Refunding while a rider is on the way to the seller: cancel the rider first.
  if (outcome !== "release" && o.deliveryId) {
    const [d] = await db.select().from(deliveries).where(eq(deliveries.id, o.deliveryId));
    if (d && !d.pickedUpAt && (d.status === "requested" || d.status === "awaiting_pickup")) {
      const cancelled = await cancelRiderAtChowdeck(d, "Order refunded by CampusCycle");
      if (!cancelled.ok) return { ok: false, error: cancelled.error };
      await closeDelivery(d.id, null, `Rider cancelled: order refunded by an admin. ${note}`);
    }
  }
  const done = outcome === "release" ? await releaseOrder(o.id, "admin", note) : await refundOrder(o.id, "admin", note, { keepDelivery: outcome === "refund_item" });
  if (done) {
    await db.transaction(async (tx) => {
      await writeAudit(tx, guard.user, { action: outcome === "release" ? "order.release" : outcome === "refund" ? "order.refund" : "order.refund_item", targetTable: "transactions", targetId: o.id, before: { status: o.status }, after: { status: outcome === "release" ? "completed" : "refunded" }, reason: note });
    });
  }
  revalidatePath("/admin/orders");
  revalidatePath("/admin/deliveries");
  return done ? { ok: true, message: outcome === "release" ? "Payment released to the seller." : outcome === "refund" ? "Buyer refunded." : "Buyer refunded for the item (delivery fee kept)." } : { ok: false, error: "Already settled." };
}
