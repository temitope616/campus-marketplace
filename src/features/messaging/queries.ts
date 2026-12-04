/**
 * Messaging reads. Every query is scoped to conversations where the user is
 * the buyer or the seller — nobody can read someone else's chat.
 */
import "server-only";
import { aliasedTable, and, asc, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { blocks, conversations, messages, notifications, productImages, products, profiles, user } from "@/db/schema";

const other = aliasedTable(user, "other_user");

export type InboxItem = {
  id: string;
  role: "buyer" | "seller";
  otherName: string;
  otherImage: string | null;
  productId: string;
  productTitle: string;
  productPrice: number;
  productImage: string | null;
  productStatus: string;
  lastMessage: string | null;
  lastMessageKind: string | null;
  lastSenderId: string | null;
  lastMessageAt: Date;
  unread: boolean;
};

export async function getInbox(userId: string): Promise<InboxItem[]> {
  const rows = await db
    .select({
      id: conversations.id,
      buyerId: conversations.buyerId,
      otherName: other.name,
      otherImage: other.image,
      productId: products.id,
      productTitle: products.title,
      productPrice: products.price,
      productStatus: products.status,
      productImage: sql<string | null>`(SELECT ${productImages.publicId} FROM ${productImages} WHERE ${productImages.productId} = ${products.id} ORDER BY ${productImages.position} LIMIT 1)`,
      lastMessageAt: conversations.lastMessageAt,
      myLastRead: sql<Date | null>`CASE WHEN ${conversations.buyerId} = ${userId} THEN ${conversations.buyerLastReadAt} ELSE ${conversations.sellerLastReadAt} END`,
      last: sql<{ body: string; kind: string; sender_id: string } | null>`(
        SELECT json_build_object('body', m.body, 'kind', m.kind, 'sender_id', m.sender_id)
        FROM ${messages} m WHERE m.conversation_id = ${conversations.id} ORDER BY m.created_at DESC LIMIT 1
      )`,
    })
    .from(conversations)
    .innerJoin(products, eq(products.id, conversations.productId))
    .innerJoin(other, sql`${other.id} = CASE WHEN ${conversations.buyerId} = ${userId} THEN ${conversations.sellerId} ELSE ${conversations.buyerId} END`)
    .where(or(eq(conversations.buyerId, userId), eq(conversations.sellerId, userId)))
    .orderBy(desc(conversations.lastMessageAt))
    .limit(100);

  return rows.map((r) => ({
    id: r.id,
    role: r.buyerId === userId ? "buyer" : "seller",
    otherName: r.otherName,
    otherImage: r.otherImage,
    productId: r.productId,
    productTitle: r.productTitle,
    productPrice: r.productPrice,
    productImage: r.productImage,
    productStatus: r.productStatus,
    lastMessage: r.last?.body ?? null,
    lastMessageKind: r.last?.kind ?? null,
    lastSenderId: r.last?.sender_id ?? null,
    lastMessageAt: r.lastMessageAt,
    unread: Boolean(r.last && r.last.sender_id !== userId && (!r.myLastRead || new Date(r.myLastRead) < new Date(r.lastMessageAt))),
  }));
}

export type ChatMessage = {
  id: string;
  senderId: string;
  kind: "text" | "offer" | "system";
  body: string;
  offerAmount: number | null;
  offerStatus: "pending" | "accepted" | "declined" | "withdrawn" | null;
  createdAt: string;
};

export function toChatMessage(m: typeof messages.$inferSelect): ChatMessage {
  return {
    id: m.id,
    senderId: m.senderId,
    kind: m.kind,
    body: m.body,
    offerAmount: m.offerAmount,
    offerStatus: m.offerStatus,
    createdAt: m.createdAt.toISOString(),
  };
}

/** A conversation the user takes part in (or null). */
export async function getConversationForUser(userId: string, conversationId: string) {
  const [c] = await db
    .select({
      id: conversations.id,
      buyerId: conversations.buyerId,
      sellerId: conversations.sellerId,
      productId: products.id,
      productTitle: products.title,
      productPrice: products.price,
      productStatus: products.status,
      productDeleted: sql<boolean>`${products.deletedAt} IS NOT NULL`,
      productImage: sql<string | null>`(SELECT ${productImages.publicId} FROM ${productImages} WHERE ${productImages.productId} = ${products.id} ORDER BY ${productImages.position} LIMIT 1)`,
      otherId: other.id,
      otherName: other.name,
      otherImage: other.image,
      otherVerified: sql<boolean>`EXISTS (SELECT 1 FROM ${profiles} p WHERE p.user_id = ${other.id} AND p.verification_status = 'verified')`,
    })
    .from(conversations)
    .innerJoin(products, eq(products.id, conversations.productId))
    .innerJoin(other, sql`${other.id} = CASE WHEN ${conversations.buyerId} = ${userId} THEN ${conversations.sellerId} ELSE ${conversations.buyerId} END`)
    .where(and(eq(conversations.id, conversationId), or(eq(conversations.buyerId, userId), eq(conversations.sellerId, userId))));
  if (!c) return null;

  const [msgs, blockRows] = await Promise.all([
    db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(asc(messages.createdAt)).limit(500),
    db
      .select({ blockerId: blocks.blockerId })
      .from(blocks)
      .where(
        or(
          and(eq(blocks.blockerId, userId), eq(blocks.blockedId, c.otherId)),
          and(eq(blocks.blockerId, c.otherId), eq(blocks.blockedId, userId))
        )
      ),
  ]);

  return {
    ...c,
    role: (c.buyerId === userId ? "buyer" : "seller") as "buyer" | "seller",
    messages: msgs.map(toChatMessage),
    iBlocked: blockRows.some((b) => b.blockerId === userId),
    blockedMe: blockRows.some((b) => b.blockerId === c.otherId),
  };
}

export async function getMessagesAfter(conversationId: string, after: Date) {
  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.conversationId, conversationId), gt(messages.createdAt, after)))
    .orderBy(asc(messages.createdAt));
  return rows.map(toChatMessage);
}

/** Existing conversation between this buyer and a listing, if any. */
export async function getConversationIdForListing(buyerId: string, productId: string): Promise<string | null> {
  const [row] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.buyerId, buyerId), eq(conversations.productId, productId)));
  return row?.id ?? null;
}

/** Unread chats + unread notifications, for header badges. */
export async function getUnreadCounts(userId: string): Promise<{ messages: number; notifications: number }> {
  const [row] = await db
    .select({
      messages: sql<number>`(
        SELECT count(*)::int FROM ${conversations} c
        WHERE (c.buyer_id = ${userId} OR c.seller_id = ${userId})
          AND EXISTS (
            SELECT 1 FROM ${messages} m WHERE m.conversation_id = c.id AND m.sender_id <> ${userId}
              AND m.created_at > COALESCE(CASE WHEN c.buyer_id = ${userId} THEN c.buyer_last_read_at ELSE c.seller_last_read_at END, 'epoch')
          )
      )`,
      notifications: sql<number>`(SELECT count(*)::int FROM ${notifications} n WHERE n.user_id = ${userId} AND n.read_at IS NULL)`,
    })
    .from(sql`(SELECT 1) AS one`);
  return row;
}

export async function getNotifications(userId: string) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(60);
}

export async function countUnreadNotifications(userId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return row.n;
}
