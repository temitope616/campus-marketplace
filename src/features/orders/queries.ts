import "server-only";
import { aliasedTable, desc, eq, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { deliveries, productImages, products, transactions, user } from "@/db/schema";

const buyer = aliasedTable(user, "buyer_user");
const seller = aliasedTable(user, "seller_user");

const orderColumns = {
  id: transactions.id,
  status: transactions.status,
  quantity: transactions.quantity,
  amountKobo: transactions.amountKobo,
  itemAmountKobo: transactions.itemAmountKobo,
  deliveryMethod: transactions.deliveryMethod,
  deliveryBaseKobo: transactions.deliveryBaseKobo,
  deliveryEarningKobo: transactions.deliveryEarningKobo,
  commissionKobo: transactions.commissionKobo,
  sellerPayoutKobo: transactions.sellerPayoutKobo,
  penaltyKobo: transactions.penaltyKobo,
  deliveryAddress: transactions.deliveryAddress,
  deliveryPhone: transactions.deliveryPhone,
  sellerMarkedDeliveredAt: transactions.sellerMarkedDeliveredAt,
  autoReleaseAt: transactions.autoReleaseAt,
  disputeReason: transactions.disputeReason,
  resolutionNote: transactions.resolutionNote,
  createdAt: transactions.createdAt,
  buyerId: transactions.buyerId,
  sellerId: transactions.sellerId,
  buyerName: buyer.name,
  buyerEmail: buyer.email,
  sellerName: seller.name,
  sellerEmail: seller.email,
  productId: products.id,
  productTitle: products.title,
  delivery: {
    id: deliveries.id,
    status: deliveries.status,
    trackingUrl: deliveries.trackingUrl,
    pin: deliveries.pin,
    reference: deliveries.reference,
    pickupArea: deliveries.pickupArea,
    pickupDirections: deliveries.pickupDirections,
    dropoffArea: deliveries.dropoffArea,
    dropoffDirections: deliveries.dropoffDirections,
    dropoffPhone: deliveries.dropoffPhone,
    pickedUpAt: deliveries.pickedUpAt,
    deliveredAt: deliveries.deliveredAt,
    failedAt: deliveries.failedAt,
    statusNote: deliveries.statusNote,
    createdAt: deliveries.createdAt,
    sellerPenaltyKobo: deliveries.sellerPenaltyKobo,
    fault: deliveries.fault,
    faultAt: deliveries.faultAt,
  },
  productImage: sql<string | null>`(SELECT ${productImages.publicId} FROM ${productImages} WHERE ${productImages.productId} = ${products.id} ORDER BY ${productImages.position} LIMIT 1)`,
};

function base() {
  return db
    .select(orderColumns)
    .from(transactions)
    .leftJoin(products, eq(products.id, transactions.productId))
    .leftJoin(buyer, eq(buyer.id, transactions.buyerId))
    .leftJoin(seller, eq(seller.id, transactions.sellerId))
    .leftJoin(deliveries, eq(deliveries.id, transactions.deliveryId));
}

export type OrderView = Awaited<ReturnType<typeof getUserOrders>>[number];

export async function getUserOrders(userId: string) {
  return base()
    .where(or(eq(transactions.buyerId, userId), eq(transactions.sellerId, userId)))
    .orderBy(desc(transactions.createdAt))
    .limit(100);
}

export async function getAllOrders(status?: string) {
  const q = base();
  return (status ? q.where(sql`${transactions.status} = ${status}`) : q).orderBy(desc(transactions.createdAt)).limit(200);
}
