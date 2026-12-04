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
import { reportReason, reportStatus } from "./enums";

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
    /** Percent, e.g. 5.00 = 5%. Used only when marketplace payments are enabled. */
    commissionRate: numeric({ precision: 5, scale: 2 }).notNull().default("5.00"),
    marketplacePaymentsEnabled: boolean().notNull().default(false),
    maintenanceMode: boolean().notNull().default(false),
    maxImagesPerListing: integer().notNull().default(6),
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
