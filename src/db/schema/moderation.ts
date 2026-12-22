/**
 * Reports, admin audit log, platform settings and app-level rate limits.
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
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { products } from "./listings";
import { feeType, reportReason, reportStatus } from "./enums";

export const reports = pgTable(
  "reports",
  {
    id: uuid().primaryKey().defaultRandom(),
    reporterId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid().references(() => products.id, { onDelete: "cascade" }),
    reportedUserId: text().references(() => user.id, { onDelete: "cascade" }),
    reason: reportReason().notNull(),
    details: text(),
    status: reportStatus().notNull().default("open"),
    resolutionNote: text(),
    resolvedBy: text().references(() => user.id, { onDelete: "set null" }),
    resolvedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("reports_has_target", sql`${t.productId} IS NOT NULL OR ${t.reportedUserId} IS NOT NULL`),
    check("reports_details_length", sql`${t.details} IS NULL OR char_length(${t.details}) <= 2000`),
    index().on(t.status, t.createdAt.desc()),
    index().on(t.productId),
    index().on(t.reportedUserId),
  ]
);

/**
 * Immutable record of every admin action. A database trigger (see the custom
 * migration) rejects UPDATE and DELETE, so not even app code can rewrite history.
 */
export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: uuid().primaryKey().defaultRandom(),
    actorId: text().references(() => user.id, { onDelete: "set null" }),
    /** Snapshot so the log stays readable even if the admin account is deleted. */
    actorEmail: text().notNull(),
    /** Dotted verb, e.g. "product.approve", "user.suspend", "settings.update". */
    action: text().notNull(),
    targetTable: text().notNull(),
    targetId: text(),
    before: jsonb(),
    after: jsonb(),
    reason: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.createdAt.desc()),
    index().on(t.targetTable, t.targetId),
    index().on(t.actorId),
  ]
);

/** Single-row configuration table (id is always 1). */
export const platformSettings = pgTable(
  "platform_settings",
  {
    id: integer().primaryKey().default(1),
    platformName: text().notNull().default("CampusCycle"),
    logoUrl: text(),
    contactEmail: text(),
    contactPhone: text(),
    listingApprovalRequired: boolean().notNull().default(true),
    /** Commission on each item sold through escrow: a percentage OR a fixed amount. */
    commissionType: feeType().notNull().default("percent"),
    /** Percent, e.g. 5.00 = 5%. */
    commissionRate: numeric({ precision: 5, scale: 2 }).notNull().default("5.00"),
    commissionFixedKobo: integer().notNull().default(0),
    /** UNUSED since Chowdeck Relay: the rider cost is now a live Chowdeck quote. Kept for old data. */
    deliveryBaseFeeKobo: integer().notNull().default(150000),
    /** The platform's earning on each delivery, on top of the Chowdeck quote (percentage of the quote OR fixed). */
    deliveryEarningType: feeType().notNull().default("fixed"),
    deliveryEarningRate: numeric({ precision: 5, scale: 2 }).notNull().default("0.00"),
    deliveryEarningFixedKobo: integer().notNull().default(20000),
    /** Escrow wallet payments on/off. */
    marketplacePaymentsEnabled: boolean().notNull().default(true),
    /** Days after purchase before held money is released automatically if the buyer neither confirms nor disputes. */
    autoReleaseDays: integer().notNull().default(7),
    withdrawalsRequireApproval: boolean().notNull().default(true),
    minWithdrawalKobo: integer().notNull().default(100000),
    maintenanceMode: boolean().notNull().default(false),
    maxImagesPerListing: integer().notNull().default(6),
    /** Automatically fund the Chowdeck Relay wallet with a Paystack transfer when it runs low. */
    chowdeckAutoTopUp: boolean().notNull().default(true),
    /** Top up when the Chowdeck wallet falls below this. */
    chowdeckTopUpThresholdKobo: integer().notNull().default(1_000_000),
    /** How much each automatic top-up sends. */
    chowdeckTopUpAmountKobo: integer().notNull().default(2_000_000),
    /** Paystack transfer recipient for the Chowdeck virtual account (created on first top-up). */
    chowdeckRecipientCode: text(),
    updatedBy: text().references(() => user.id, { onDelete: "set null" }),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("platform_settings_singleton", sql`${t.id} = 1`),
    check("platform_settings_commission_range", sql`${t.commissionRate} >= 0 AND ${t.commissionRate} <= 100`),
    check("platform_settings_max_images", sql`${t.maxImagesPerListing} BETWEEN 1 AND 10`),
    check("platform_settings_delivery_rate", sql`${t.deliveryEarningRate} >= 0 AND ${t.deliveryEarningRate} <= 100`),
    check("platform_settings_fees_non_negative", sql`${t.commissionFixedKobo} >= 0 AND ${t.deliveryBaseFeeKobo} >= 0 AND ${t.deliveryEarningFixedKobo} >= 0`),
    check("platform_settings_auto_release", sql`${t.autoReleaseDays} BETWEEN 1 AND 30`),
    check("platform_settings_top_up", sql`${t.chowdeckTopUpThresholdKobo} >= 0 AND ${t.chowdeckTopUpAmountKobo} >= 10000`),
  ]
);

/** Fixed-window counters for app actions (messages, listings, reports). */
export const appRateLimits = pgTable(
  "app_rate_limits",
  {
    key: text().notNull(),
    windowStart: timestamp({ withTimezone: true }).notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })]
);
