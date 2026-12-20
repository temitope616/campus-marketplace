/**
 * Conversations, messages (incl. offers), blocks, notifications.
 */
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { products } from "./listings";
import { messageKind, notificationType, offerStatus } from "./enums";

/** One conversation per (listing, buyer). */
export const conversations = pgTable(
  "conversations",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    buyerId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sellerId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    lastMessageAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    buyerLastReadAt: timestamp({ withTimezone: true }),
    sellerLastReadAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex().on(t.productId, t.buyerId),
    check("conversations_not_self", sql`${t.buyerId} <> ${t.sellerId}`),
    index().on(t.buyerId, t.lastMessageAt.desc()),
    index().on(t.sellerId, t.lastMessageAt.desc()),
  ]
);

export const messages = pgTable(
  "messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: messageKind().notNull().default("text"),
    body: text().notNull(),
    /** Whole naira; only for kind = 'offer'. */
    offerAmount: integer(),
    offerStatus: offerStatus(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.conversationId, t.createdAt),
    check("messages_body_length", sql`char_length(${t.body}) BETWEEN 1 AND 2000`),
    check(
      "messages_offer_fields",
      sql`(${t.kind} = 'offer') = (${t.offerAmount} IS NOT NULL AND ${t.offerStatus} IS NOT NULL)`
    ),
    check("messages_offer_positive", sql`${t.offerAmount} IS NULL OR ${t.offerAmount} > 0`),
  ]
);

export const blocks = pgTable(
  "blocks",
  {
    blockerId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    blockedId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    check("blocks_not_self", sql`${t.blockerId} <> ${t.blockedId}`),
    index().on(t.blockedId),
  ]
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: notificationType().notNull(),
    title: text().notNull(),
    body: text(),
    /** In-app path to open, e.g. /dashboard/messages/… */
    link: text(),
    readAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.userId, t.createdAt.desc()),
    index("notifications_unread_idx").on(t.userId).where(sql`${t.readAt} IS NULL`),
  ]
);

/**
 * Web Push subscriptions: one per browser/device a user turned notifications on for.
 * Lets CampusCycle notify people (new message, offer, order, verification…) even when the site is closed.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text().notNull().unique(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    userAgent: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.userId)]
);
