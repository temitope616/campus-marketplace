/**
 * Chowdeck Relay deliveries booked by CampusCycle, the webhook events Chowdeck sends,
 * and the automatic top-ups that fund CampusCycle's Relay wallet. Amounts in KOBO.
 *
 * One delivery = one rider trip from one seller to one buyer. A cart checkout with several
 * items from the same seller creates several orders (transactions) that share one delivery.
 * The money state lives on the orders; the delivery only tracks the rider.
 */
import { sql } from "drizzle-orm";
import { check, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { deliveryFault, deliveryStatus, topUpStatus } from "./enums";

export const deliveries = pgTable(
  "deliveries",
  {
    id: uuid().primaryKey().defaultRandom(),
    buyerId: text().references(() => user.id, { onDelete: "set null" }),
    sellerId: text().references(() => user.id, { onDelete: "set null" }),
    status: deliveryStatus().notNull().default("awaiting_seller"),
    /** How many times a rider was booked (re-bookings after a failed pickup add one). */
    attempt: integer().notNull().default(0),
    /** Our reference for the CURRENT booking, `${id}-${attempt}`. Chowdeck rejects reused references. */
    reference: text().unique(),
    /** Chowdeck's own id for the current booking. */
    chowdeckId: text(),
    trackingUrl: text(),
    /** 4-digit PIN the buyer gives the rider on arrival. Shown to the buyer only. */
    pin: integer(),

    // Pickup (seller). The area is what Chowdeck puts on the map; directions are for the rider.
    pickupArea: text(),
    pickupDirections: text(),
    pickupLat: doublePrecision(),
    pickupLng: doublePrecision(),
    pickupPhone: text(),
    // Drop-off (buyer).
    dropoffArea: text().notNull(),
    dropoffDirections: text(),
    dropoffLat: doublePrecision(),
    dropoffLng: doublePrecision(),
    dropoffPhone: text().notNull(),

    itemType: text().notNull().default("parcel"),
    /** Sent to Chowdeck as estimated_order_amount: covers loss or damage up to the items' price. */
    itemValueKobo: integer().notNull(),

    /** What the buyer paid for the rider (the Chowdeck quote at checkout, without CampusCycle's markup). */
    chargedKobo: integer().notNull(),
    /** The checkout quote, kept for the record (it expires; a fresh quote is used when booking). */
    checkoutFeeId: text(),
    quotedAt: timestamp({ withTimezone: true }),
    /** Fee id of the current booking. */
    feeId: text(),
    /** Total charged by Chowdeck across every booking and redelivery. */
    costKobo: integer().notNull().default(0),
    /** Total Chowdeck refunded to our wallet (cancellations). */
    refundedKobo: integer().notNull().default(0),
    /** Re-booking cost taken from the seller's payout (seller wasn't ready). */
    sellerPenaltyKobo: integer().notNull().default(0),
    /** Redelivery fees the buyer paid from their wallet (rider couldn't reach them). */
    buyerPaidKobo: integer().notNull().default(0),

    /** Last raw status string Chowdeck reported, and any reason it gave. */
    chowdeckStatus: text(),
    statusNote: text(),
    fault: deliveryFault(),
    faultNote: text(),
    faultAt: timestamp({ withTimezone: true }),

    requestedAt: timestamp({ withTimezone: true }),
    pickedUpAt: timestamp({ withTimezone: true }),
    deliveredAt: timestamp({ withTimezone: true }),
    failedAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    lastSyncedAt: timestamp({ withTimezone: true }),
    /** Admins were told this delivery needs a decision (so the alert is sent once). */
    adminAlertedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("deliveries_money_non_negative", sql`${t.chargedKobo} >= 0 AND ${t.costKobo} >= 0 AND ${t.refundedKobo} >= 0 AND ${t.sellerPenaltyKobo} >= 0 AND ${t.buyerPaidKobo} >= 0`),
    check("deliveries_pin_range", sql`${t.pin} IS NULL OR ${t.pin} BETWEEN 1000 AND 9999`),
    index().on(t.status, t.updatedAt),
    index().on(t.sellerId, t.faultAt),
    index().on(t.buyerId, t.faultAt),
    index().on(t.chowdeckId),
  ]
);

/**
 * Every signed webhook Chowdeck sends, stored raw for debugging. `dedupeKey` (reference + status)
 * makes retries harmless. Requests with a bad signature are rejected and never stored.
 */
export const deliveryEvents = pgTable(
  "delivery_events",
  {
    id: uuid().primaryKey().defaultRandom(),
    deliveryId: uuid().references(() => deliveries.id, { onDelete: "set null" }),
    source: text().notNull().default("webhook"), // "webhook" | "sync"
    category: text(),
    reference: text(),
    status: text(),
    dedupeKey: text().notNull().unique(),
    payload: jsonb().notNull(),
    processedAt: timestamp({ withTimezone: true }),
    error: text(),
    receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.deliveryId, t.receivedAt.desc()), index().on(t.receivedAt.desc())]
);

/** Paystack transfers from CampusCycle's balance into the Chowdeck Relay wallet. */
export const chowdeckTopUps = pgTable(
  "chowdeck_top_ups",
  {
    id: uuid().primaryKey().defaultRandom(),
    amountKobo: integer().notNull(),
    /** Chowdeck wallet balance when the top-up was triggered. */
    balanceBeforeKobo: integer().notNull(),
    reference: text().notNull().unique(),
    transferCode: text(),
    status: topUpStatus().notNull().default("pending"),
    reason: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [check("chowdeck_top_ups_amount_positive", sql`${t.amountKobo} > 0`), index().on(t.createdAt.desc())]
);
