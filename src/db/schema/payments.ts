/**
 * Featured listing packages, payments (Paystack), marketplace transactions and commissions.
 * All money here is in KOBO (₦1 = 100 kobo), the unit Paystack uses.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { products } from "./listings";
import { deliveries } from "./delivery";
import { deliveryMethod, featuredStatus, paymentPurpose, paymentStatus, transactionStatus } from "./enums";

export const featuredPackages = pgTable(
  "featured_packages",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    durationDays: integer().notNull(),
    priceKobo: integer().notNull(),
    isActive: boolean().notNull().default(true),
    sortOrder: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("featured_packages_duration", sql`${t.durationDays} BETWEEN 1 AND 90`),
    check("featured_packages_price", sql`${t.priceKobo} >= 10000`), // Paystack minimum ₦100
  ]
);

/**
 * Escrow order: the buyer's wallet money is held here until they confirm they
 * received the item, then released to the seller minus platform fees.
 * All fee amounts are snapshotted at purchase time.
 */
export const transactions = pgTable(
  "transactions",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid().references(() => products.id, { onDelete: "set null" }),
    buyerId: text().references(() => user.id, { onDelete: "set null" }),
    sellerId: text().references(() => user.id, { onDelete: "set null" }),
    /** Pieces bought in this order (item amount = unit price × quantity). */
    quantity: integer().notNull().default(1),
    /** Total the buyer paid (item + delivery). */
    amountKobo: integer().notNull(),
    itemAmountKobo: integer().notNull().default(0),
    deliveryMethod: deliveryMethod().notNull().default("meetup"),
    /**
     * Rider cost the buyer paid. chowdeck_relay: CampusCycle keeps it to pay Chowdeck.
     * Old "chowdeck" orders: passed to the seller, who booked the rider.
     */
    deliveryBaseKobo: integer().notNull().default(0),
    /** Platform's earning on delivery. */
    deliveryEarningKobo: integer().notNull().default(0),
    /** Platform's commission on the item. */
    commissionKobo: integer().notNull().default(0),
    /** What the seller receives on release: item − commission − penalty (+ delivery base on old "chowdeck" orders). */
    sellerPayoutKobo: integer().notNull().default(0),
    /** Re-booking cost taken from the payout because the seller wasn't ready when the rider came. */
    penaltyKobo: integer().notNull().default(0),
    /** The Chowdeck delivery carrying this order (chowdeck_relay only). */
    deliveryId: uuid().references(() => deliveries.id, { onDelete: "set null" }),
    deliveryAddress: text(),
    deliveryPhone: text(),
    status: transactionStatus().notNull().default("initiated"),
    /** Seller tapped "I've sent the package out". Only then can the buyer confirm receipt. */
    sellerMarkedDeliveredAt: timestamp({ withTimezone: true }),
    autoReleaseAt: timestamp({ withTimezone: true }),
    completedAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    disputeReason: text(),
    disputeOpenedAt: timestamp({ withTimezone: true }),
    resolutionNote: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("transactions_quantity_positive", sql`${t.quantity} >= 1`),
    check("transactions_amount_positive", sql`${t.amountKobo} > 0`),
    check("transactions_amounts_balance", sql`${t.amountKobo} = ${t.itemAmountKobo} + ${t.deliveryBaseKobo} + ${t.deliveryEarningKobo}`),
    check(
      "transactions_payout_balance",
      sql`${t.sellerPayoutKobo} = ${t.itemAmountKobo} - ${t.commissionKobo} - ${t.penaltyKobo} + CASE WHEN ${t.deliveryMethod} = 'chowdeck' THEN ${t.deliveryBaseKobo} ELSE 0 END`
    ),
    check("transactions_penalty_non_negative", sql`${t.penaltyKobo} >= 0`),
    index().on(t.status),
    index().on(t.buyerId, t.createdAt.desc()),
    index().on(t.sellerId, t.createdAt.desc()),
    index().on(t.deliveryId),
  ]
);

/** Platform earnings, recorded when an escrow order is released to the seller. */
export const commissions = pgTable("commissions", {
  id: uuid().primaryKey().defaultRandom(),
  transactionId: uuid()
    .notNull()
    .unique()
    .references(() => transactions.id, { onDelete: "cascade" }),
  /** Snapshot of the rate at the time of sale (percent, or 0 when a fixed fee was used). */
  ratePercent: numeric({ precision: 5, scale: 2 }).notNull(),
  /** Commission on the item. */
  amountKobo: integer().notNull(),
  /** Earning on delivery. */
  deliveryEarningKobo: integer().notNull().default(0),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * Every Paystack payment attempt. `fulfilledAt` is the idempotency guard:
 * a payment is fulfilled at most once even if Paystack retries the webhook.
 */
export const payments = pgTable(
  "payments",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    purpose: paymentPurpose().notNull(),
    reference: text().notNull().unique(),
    /** Amount charged by Paystack (includes the card processing fee for deposits). */
    amountKobo: integer().notNull(),
    /** For wallet deposits: how much is credited to the wallet once verified. */
    walletCreditKobo: integer(),
    currency: text().notNull().default("NGN"),
    status: paymentStatus().notNull().default("pending"),
    productId: uuid().references(() => products.id, { onDelete: "set null" }),
    packageId: uuid().references(() => featuredPackages.id, { onDelete: "set null" }),
    transactionId: uuid().references(() => transactions.id, { onDelete: "set null" }),
    paystackTransactionId: text(),
    channel: text(),
    failureReason: text(),
    paidAt: timestamp({ withTimezone: true }),
    fulfilledAt: timestamp({ withTimezone: true }),
    /** Verified Paystack response, kept for auditing. */
    providerResponse: jsonb(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("payments_amount_positive", sql`${t.amountKobo} > 0`),
    index().on(t.userId, t.createdAt.desc()),
    index().on(t.status, t.createdAt.desc()),
  ]
);

export const featuredListings = pgTable(
  "featured_listings",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    packageId: uuid().references(() => featuredPackages.id, { onDelete: "set null" }),
    /** Null when an admin granted the promotion manually. */
    paymentId: uuid()
      .unique()
      .references(() => payments.id, { onDelete: "set null" }),
    grantedBy: text().references(() => user.id, { onDelete: "set null" }),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    status: featuredStatus().notNull().default("active"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("featured_listings_period", sql`${t.endsAt} > ${t.startsAt}`),
    index().on(t.productId),
    index().on(t.endsAt),
  ]
);
