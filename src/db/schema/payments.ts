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
import { featuredStatus, paymentPurpose, paymentStatus, transactionStatus } from "./enums";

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

/** Marketplace sale between two students. Inactive until marketplace payments are enabled. */
export const transactions = pgTable(
  "transactions",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid().references(() => products.id, { onDelete: "set null" }),
    buyerId: text().references(() => user.id, { onDelete: "set null" }),
    sellerId: text().references(() => user.id, { onDelete: "set null" }),
    amountKobo: integer().notNull(),
    status: transactionStatus().notNull().default("initiated"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [check("transactions_amount_positive", sql`${t.amountKobo} > 0`), index().on(t.status)]
);

export const commissions = pgTable("commissions", {
  id: uuid().primaryKey().defaultRandom(),
  transactionId: uuid()
    .notNull()
    .unique()
    .references(() => transactions.id, { onDelete: "cascade" }),
  /** Snapshot of the rate at the time of sale. */
  ratePercent: numeric({ precision: 5, scale: 2 }).notNull(),
  amountKobo: integer().notNull(),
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
    amountKobo: integer().notNull(),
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
