import "server-only";
import { aliasedTable, and, desc, eq, gte, inArray, isNotNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { chowdeckTopUps, deliveries, deliveryEvents, products, transactions, user } from "@/db/schema";
import { ACTIVE_STATUSES, REDELIVERY_WINDOW_HOURS, SELLER_REQUEST_DEADLINE_DAYS, STRIKE_WINDOW_DAYS } from "@/lib/delivery-rules";

const buyer = aliasedTable(user, "d_buyer");
const seller = aliasedTable(user, "d_seller");

export type AdminDeliveryTab = "attention" | "active" | "waiting" | "delivered" | "closed";

/** Deliveries for the admin page, with the orders they carry and their latest events. */
export async function getDeliveriesForAdmin(tab: AdminDeliveryTab) {
  const waitingSince = new Date(Date.now() - (SELLER_REQUEST_DEADLINE_DAYS - 1) * 86_400_000);
  const stuckBooking = new Date(Date.now() - 15 * 60_000);
  const where =
    tab === "attention"
      ? or(eq(deliveries.status, "failed"), and(eq(deliveries.status, "booking"), lt(deliveries.updatedAt, stuckBooking)), and(eq(deliveries.status, "awaiting_seller"), lt(deliveries.createdAt, waitingSince)))
      : tab === "active"
        ? inArray(deliveries.status, ACTIVE_STATUSES)
        : tab === "waiting"
          ? eq(deliveries.status, "awaiting_seller")
          : tab === "delivered"
            ? eq(deliveries.status, "delivered")
            : eq(deliveries.status, "cancelled");

  const rows = await db
    .select({ d: deliveries, buyerName: buyer.name, buyerEmail: buyer.email, sellerName: seller.name, sellerEmail: seller.email })
    .from(deliveries)
    .leftJoin(buyer, eq(buyer.id, deliveries.buyerId))
    .leftJoin(seller, eq(seller.id, deliveries.sellerId))
    .where(where)
    .orderBy(desc(deliveries.updatedAt))
    .limit(100);
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.d.id);
  const [orders, events] = await Promise.all([
    db
      .select({ id: transactions.id, deliveryId: transactions.deliveryId, status: transactions.status, quantity: transactions.quantity, amountKobo: transactions.amountKobo, earningKobo: transactions.deliveryEarningKobo, title: products.title })
      .from(transactions)
      .leftJoin(products, eq(products.id, transactions.productId))
      .where(inArray(transactions.deliveryId, ids)),
    db
      .select({ id: deliveryEvents.id, deliveryId: deliveryEvents.deliveryId, reference: deliveryEvents.reference, source: deliveryEvents.source, category: deliveryEvents.category, status: deliveryEvents.status, error: deliveryEvents.error, processedAt: deliveryEvents.processedAt, receivedAt: deliveryEvents.receivedAt })
      .from(deliveryEvents)
      .where(or(inArray(deliveryEvents.deliveryId, ids), inArray(deliveryEvents.reference, rows.map((r) => r.d.reference).filter((x): x is string => Boolean(x)))))
      .orderBy(desc(deliveryEvents.receivedAt))
      .limit(400),
  ]);

  return rows.map((r) => ({
    ...r,
    orders: orders.filter((o) => o.deliveryId === r.d.id),
    events: events.filter((e) => e.deliveryId === r.d.id || (r.d.reference && e.reference?.startsWith(r.d.id))).slice(0, 12),
    redeliveryOverdue: r.d.status === "failed" && Boolean(r.d.pickedUpAt) && Boolean(r.d.failedAt) && r.d.failedAt! < new Date(Date.now() - REDELIVERY_WINDOW_HOURS * 3_600_000),
  }));
}
export type AdminDelivery = Awaited<ReturnType<typeof getDeliveriesForAdmin>>[number];

/** Delivery counts per tab, for the badges. */
export async function getDeliveryCounts() {
  const [row] = await db
    .select({
      failed: sql<number>`count(*) FILTER (WHERE ${deliveries.status} = 'failed')::int`,
      active: sql<number>`count(*) FILTER (WHERE ${inArray(deliveries.status, ACTIVE_STATUSES)})::int`,
      waiting: sql<number>`count(*) FILTER (WHERE ${deliveries.status} = 'awaiting_seller')::int`,
    })
    .from(deliveries);
  return row ?? { failed: 0, active: 0, waiting: 0 };
}

/** Webhooks that couldn't be matched or applied (worth a look when wiring up Chowdeck). */
export async function getUnappliedEvents() {
  return db.select().from(deliveryEvents).where(and(isNotNull(deliveryEvents.error), sql`${deliveryEvents.processedAt} IS NULL`)).orderBy(desc(deliveryEvents.receivedAt)).limit(20);
}

/** Strikes (faults) per user in the last 30 days, as seller and as buyer. */
export async function getStrikeCounts(userIds?: string[]) {
  const since = new Date(Date.now() - STRIKE_WINDOW_DAYS * 86_400_000);
  const rows = await db
    .select({ sellerId: deliveries.sellerId, buyerId: deliveries.buyerId, fault: deliveries.fault })
    .from(deliveries)
    .where(
      and(
        isNotNull(deliveries.fault),
        gte(deliveries.faultAt, since),
        userIds ? or(inArray(deliveries.sellerId, userIds.length ? userIds : [""]), inArray(deliveries.buyerId, userIds.length ? userIds : [""])) : undefined
      )
    );
  const counts = new Map<string, { asSeller: number; asBuyer: number }>();
  const bump = (id: string | null, key: "asSeller" | "asBuyer") => {
    if (!id) return;
    const c = counts.get(id) ?? { asSeller: 0, asBuyer: 0 };
    c[key]++;
    counts.set(id, c);
  };
  for (const r of rows) {
    if (r.fault === "seller") bump(r.sellerId, "asSeller");
    if (r.fault === "buyer") bump(r.buyerId, "asBuyer");
  }
  return counts;
}

/** Users with the most strikes in the last 30 days. */
export async function getStrikeLeaders() {
  const counts = await getStrikeCounts();
  const ids = [...counts.keys()];
  if (ids.length === 0) return [];
  const users = await db.select({ id: user.id, name: user.name, email: user.email, banned: user.banned }).from(user).where(inArray(user.id, ids));
  return users
    .map((u) => ({ ...u, ...counts.get(u.id)! }))
    .sort((a, b) => b.asSeller + b.asBuyer - (a.asSeller + a.asBuyer))
    .slice(0, 30);
}

export async function getRecentTopUps() {
  return db.select().from(chowdeckTopUps).orderBy(desc(chowdeckTopUps.createdAt)).limit(15);
}

/** Money summary: what buyers paid for riders vs what Chowdeck charged (CampusCycle absorbs the difference). */
export async function getDeliveryMoney() {
  const [row] = await db
    .select({
      charged: sql<number>`COALESCE(SUM(${deliveries.chargedKobo}), 0)::int`,
      cost: sql<number>`COALESCE(SUM(${deliveries.costKobo}), 0)::int`,
      refunded: sql<number>`COALESCE(SUM(${deliveries.refundedKobo}), 0)::int`,
      penalties: sql<number>`COALESCE(SUM(${deliveries.sellerPenaltyKobo}), 0)::int`,
      buyerPaid: sql<number>`COALESCE(SUM(${deliveries.buyerPaidKobo}), 0)::int`,
    })
    .from(deliveries)
    .where(isNotNull(deliveries.reference));
  return row ?? { charged: 0, cost: 0, refunded: 0, penalties: 0, buyerPaid: 0 };
}
