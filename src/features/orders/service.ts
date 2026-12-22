/**
 * Escrow settlement. Release and refund lock the order row, check its state,
 * move the money and record everything in one database transaction — so an
 * order can never be paid out twice, or both paid out and refunded.
 */
import "server-only";
import { revalidateTag, updateTag } from "next/cache";
import { and, eq, isNotNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { commissions, messages, conversations, products, transactions } from "@/db/schema";
import { notify, type Tx } from "@/lib/audit";
import { formatKobo } from "@/lib/money";
import { moveMoney } from "@/features/wallet/ledger";

type OrderRow = typeof transactions.$inferSelect;

async function lockOrder(tx: Tx, orderId: string): Promise<OrderRow | null> {
  const rows = await tx.execute<{ id: string }>(sql`SELECT id FROM transactions WHERE id = ${orderId} FOR UPDATE`);
  if (rows.length === 0) return null;
  const [order] = await tx.select().from(transactions).where(eq(transactions.id, orderId));
  return order ?? null;
}

async function chatNote(tx: Tx, order: OrderRow, body: string) {
  if (!order.productId || !order.buyerId || !order.sellerId) return;
  const [conv] = await tx
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.productId, order.productId), eq(conversations.buyerId, order.buyerId)));
  if (!conv) return;
  await tx.insert(messages).values({ conversationId: conv.id, senderId: order.sellerId, kind: "system", body });
  await tx.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, conv.id));
}

/** Pay the seller (buyer confirmed, auto-release, or admin decision). */
export async function releaseOrder(orderId: string, reason: "buyer_confirmed" | "auto" | "admin", note?: string) {
  return db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!order || !["paid", "disputed"].includes(order.status) || !order.sellerId) return false;

    await tx.update(transactions).set({ status: "completed", completedAt: new Date(), resolutionNote: note ?? null }).where(eq(transactions.id, order.id));
    await moveMoney(tx, {
      userId: order.sellerId,
      amountKobo: order.sellerPayoutKobo,
      type: "sale",
      description: "Sale completed (after CampusCycle fees)",
      transactionId: order.id,
    });
    const [s] = await tx.execute<{ commission_type: string; commission_rate: string }>(sql`SELECT commission_type, commission_rate FROM platform_settings WHERE id = 1`);
    await tx.insert(commissions).values({
      transactionId: order.id,
      ratePercent: s?.commission_type === "percent" ? s.commission_rate : "0",
      amountKobo: order.commissionKobo,
      deliveryEarningKobo: order.deliveryEarningKobo,
    }).onConflictDoNothing();
    const why = reason === "buyer_confirmed" ? "The buyer confirmed they received the item." : reason === "auto" ? "No problem was reported in time, so payment was released automatically." : "Released by CampusCycle after review.";
    await notify(tx, order.sellerId, { type: "payment_success", title: `${formatKobo(order.sellerPayoutKobo)} added to your wallet`, body: why, link: "/dashboard/wallet" });
    if (order.buyerId) await notify(tx, order.buyerId, { type: "system", title: "Order completed", body: why, link: "/dashboard/orders" });
    await chatNote(tx, order, `Payment of ${formatKobo(order.sellerPayoutKobo)} released to the seller. ${why}`);
    return true;
  });
}

/**
 * Return the buyer's money (seller cancelled, the seller never booked a rider, or admin decided).
 * keepDelivery: refund the item only. Used when the buyer caused a failed delivery, since the rider was already paid.
 */
export async function refundOrder(orderId: string, by: "seller" | "admin" | "auto", note?: string, opts: { keepDelivery?: boolean } = {}) {
  const done = await db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (!order || !["paid", "disputed"].includes(order.status) || !order.buyerId) return false;

    const refundKobo = opts.keepDelivery ? order.amountKobo - order.deliveryBaseKobo - order.deliveryEarningKobo : order.amountKobo;
    await tx.update(transactions).set({ status: "refunded", cancelledAt: new Date(), resolutionNote: note ?? null }).where(eq(transactions.id, order.id));
    await moveMoney(tx, { userId: order.buyerId, amountKobo: refundKobo, type: "refund", description: opts.keepDelivery ? "Order refunded (item only; the delivery was used)" : "Order refunded", transactionId: order.id });
    // Put the pieces back in stock; a sold-out listing goes back on sale.
    if (order.productId) {
      await tx
        .update(products)
        .set({
          quantity: sql`LEAST(${products.quantity} + ${order.quantity}, 999)`,
          status: sql`CASE WHEN ${products.status} = 'sold' THEN 'active'::product_status ELSE ${products.status} END`,
          soldAt: null,
        })
        .where(and(eq(products.id, order.productId), sql`${products.deletedAt} IS NULL`));
    }

    const why = by === "seller" ? "The seller cancelled the order." : by === "auto" ? `Cancelled automatically: ${note ?? "the seller didn't act in time."}` : `CampusCycle refunded this order${note ? `: ${note}` : "."}`;
    await notify(tx, order.buyerId, { type: "payment_success", title: `${formatKobo(refundKobo)} refunded to your wallet`, body: why, link: "/dashboard/wallet" });
    if (order.sellerId) await notify(tx, order.sellerId, { type: "system", title: "Order refunded", body: why, link: "/dashboard/orders" });
    await chatNote(tx, order, `Order refunded: ${formatKobo(refundKobo)} returned to the buyer.`);
    return true;
  });
  if (done) {
    // "auto" refunds come from the scheduled check (a route handler), where updateTag isn't allowed.
    if (by === "auto") revalidateTag("listings", "max");
    else updateTag("listings");
  }
  return done;
}

/** Release orders whose auto-release date has passed (no cron needed: called when orders are viewed). */
export async function releaseDueOrders(userId?: string) {
  const due = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(
      and(
        eq(transactions.status, "paid"),
        isNotNull(transactions.sellerMarkedDeliveredAt), // never pay out for a package that was never sent
        lt(transactions.autoReleaseAt, new Date()),
        userId ? sql`(${transactions.buyerId} = ${userId} OR ${transactions.sellerId} = ${userId})` : undefined
      )
    )
    .limit(50);
  for (const o of due) await releaseOrder(o.id, "auto");
  return due.length;
}
