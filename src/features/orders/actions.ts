"use server";

import { revalidatePath, updateTag } from "next/cache";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { blocks, conversations, messages, products, profiles, transactions, wallets } from "@/db/schema";
import { notify, writeAudit } from "@/lib/audit";
import { computeOrderFees } from "@/lib/fees";
import { formatKobo } from "@/lib/money";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";
import { readSettings } from "@/features/settings/queries";
import { InsufficientFundsError, moveMoney } from "@/features/wallet/ledger";
import { refundOrder, releaseOrder } from "./service";

type Result = { ok: true; message?: string; orderId?: string } | { ok: false; error: string; topUpKobo?: number };

const checkoutSchema = z.object({
  productId: z.uuid(),
  delivery: z.enum(["meetup", "chowdeck"]),
  address: z.string().trim().max(300).optional().default(""),
  phone: z.string().trim().max(20).optional().default(""),
  offerId: z.union([z.uuid(), z.literal("")]).optional().default(""),
});

/** The price this buyer pays: the listing price, or an offer the seller accepted. */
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

export async function createOrderAction(input: z.input<typeof checkoutSchema>): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const me = guard.user;
  if (!me.emailVerified) return { ok: false, error: "Confirm your email first." };

  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check the delivery details." };
  const data = parsed.data;
  // No address typed? Use the one saved on the buyer's profile.
  if (data.delivery === "chowdeck" && (!data.address || !data.phone)) {
    const [p] = await db.select({ address: profiles.address, whatsapp: profiles.whatsappNumber, phone: profiles.phone }).from(profiles).where(eq(profiles.userId, me.id));
    data.address ||= p?.address ?? "";
    data.phone ||= p?.whatsapp ?? p?.phone ?? "";
  }
  if (data.delivery === "chowdeck" && (data.address.length < 8 || !/^(?:\+?234|0)[789][01]\d{8}$/.test(data.phone.replace(/\s/g, "")))) {
    return { ok: false, error: "Enter a delivery address and a valid phone number for the rider." };
  }

  const settings = await readSettings();
  if (!settings.marketplacePaymentsEnabled) return { ok: false, error: "Secure payments are currently turned off." };
  if (!(await consumeRateLimit(`order:${me.id}`, 10, 60 * 60))) return { ok: false, error: "Too many attempts. Try again later." };

  const [product] = await db
    .select({ id: products.id, sellerId: products.sellerId, title: products.title, price: products.price, status: products.status, chowdeck: products.chowdeckDelivery })
    .from(products)
    .where(and(eq(products.id, data.productId), isNull(products.deletedAt)));
  if (!product || product.status !== "active") return { ok: false, error: "This item is no longer available." };
  if (product.sellerId === me.id) return { ok: false, error: "You can't buy your own listing." };

  const [blocked] = await db
    .select({ x: blocks.blockerId })
    .from(blocks)
    .where(or(and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, product.sellerId)), and(eq(blocks.blockerId, product.sellerId), eq(blocks.blockedId, me.id))));
  if (blocked) return { ok: false, error: "You can't buy from this seller." };

  const priceNaira = await priceFor(me.id, product.id, product.price, data.offerId);
  const fees = computeOrderFees(priceNaira * 100, data.delivery === "chowdeck", settings);

  const [wallet] = await db.select({ balance: wallets.balanceKobo }).from(wallets).where(eq(wallets.userId, me.id));
  const balance = wallet?.balance ?? 0;
  if (balance < fees.totalKobo) {
    return { ok: false, error: `Top up ${formatKobo(fees.totalKobo - balance)} to complete this purchase.`, topUpKobo: fees.totalKobo - balance };
  }

  try {
    const orderId = await db.transaction(async (tx) => {
      // Lock the listing so two buyers can't pay for the same item at once.
      const [locked] = await tx.execute<{ status: string }>(sql`SELECT status FROM products WHERE id = ${product.id} FOR UPDATE`);
      if (locked?.status !== "active") throw new Error("SOLD");

      const [order] = await tx
        .insert(transactions)
        .values({
          productId: product.id,
          buyerId: me.id,
          sellerId: product.sellerId,
          amountKobo: fees.totalKobo,
          itemAmountKobo: fees.itemKobo,
          deliveryMethod: data.delivery,
          deliveryBaseKobo: fees.deliveryBaseKobo,
          deliveryEarningKobo: fees.deliveryEarningKobo,
          commissionKobo: fees.commissionKobo,
          sellerPayoutKobo: fees.sellerPayoutKobo,
          deliveryAddress: data.delivery === "chowdeck" ? data.address : null,
          deliveryPhone: data.delivery === "chowdeck" ? data.phone : null,
          status: "paid",
          autoReleaseAt: new Date(Date.now() + settings.autoReleaseDays * 86_400_000),
        })
        .returning({ id: transactions.id });

      await moveMoney(tx, { userId: me.id, amountKobo: -fees.totalKobo, type: "purchase", description: `Paid into escrow: ${product.title}`, transactionId: order.id });
      // Reserve the item: it disappears from the marketplace while the order is open.
      await tx.update(products).set({ status: "sold" }).where(eq(products.id, product.id));

      const [conv] = await tx
        .insert(conversations)
        .values({ productId: product.id, buyerId: me.id, sellerId: product.sellerId })
        .onConflictDoUpdate({ target: [conversations.productId, conversations.buyerId], set: { lastMessageAt: new Date() } })
        .returning({ id: conversations.id });
      await tx.insert(messages).values({
        conversationId: conv.id,
        senderId: me.id,
        kind: "system",
        body: `Paid ${formatKobo(fees.totalKobo)} securely. The money is held by CampusCycle until the buyer confirms they received the item.${data.delivery === "chowdeck" ? ` Delivery: Chowdeck rider to ${data.address}.` : " Delivery: meet on Ojo campus."}`,
      });
      await notify(tx, product.sellerId, {
        type: "system",
        title: `"${product.title}" has been paid for`,
        body: `${formatKobo(fees.itemKobo)} is held safely. ${data.delivery === "chowdeck" ? "Book a Chowdeck rider to the buyer's address." : "Arrange a meetup with the buyer in chat."}`,
        link: "/dashboard/orders?tab=selling",
      });
      return order.id;
    });
    updateTag("listings");
    revalidatePath("/dashboard/orders");
    return { ok: true, orderId, message: "Payment successful. The seller has been notified." };
  } catch (error) {
    if (error instanceof InsufficientFundsError) return { ok: false, error: "Your wallet balance isn't enough." };
    if (error instanceof Error && error.message === "SOLD") return { ok: false, error: "Someone just bought this item." };
    throw error;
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
  await db.transaction(async (tx) => {
    await tx.update(transactions).set({ sellerMarkedDeliveredAt: new Date() }).where(eq(transactions.id, o.id));
    if (o.buyerId) await notify(tx, o.buyerId, { type: "system", title: "Seller says your item was delivered", body: "If you've received it and it's as described, confirm to release payment.", link: "/dashboard/orders" });
  });
  revalidatePath("/dashboard/orders");
  return { ok: true, message: "Buyer notified." };
}

export async function confirmReceivedAction(orderId: string): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const o = await loadOrder(orderId);
  if (!o || o.buyerId !== guard.user.id || o.status !== "paid") return { ok: false, error: "This order can't be confirmed." };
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
