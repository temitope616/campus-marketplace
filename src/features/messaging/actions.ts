"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { blocks, conversations, messages, notifications, products, reports } from "@/db/schema";
import { notify, pushLater } from "@/lib/audit";
import { formatNaira } from "@/lib/money";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction, type CurrentUser } from "@/lib/session";
import { getMessagesAfter, getUnreadCounts, toChatMessage, type ChatMessage } from "./queries";

type Fail = { ok: false; error: string; needsLogin?: boolean };

const body = z.string().trim().min(1, "Type a message").max(2000, "Message is too long");
const amount = z.coerce.number().int("Whole naira only").min(100, "Offer at least ₦100").max(50_000_000);

async function chatGuard(): Promise<{ ok: true; user: CurrentUser } | Fail> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: "Log in to chat with sellers.", needsLogin: true };
  if (!guard.user.emailVerified) return { ok: false, error: "Confirm your email to start chatting." };
  return guard;
}

async function isBlocked(a: string, b: string) {
  const [row] = await db
    .select({ x: blocks.blockerId })
    .from(blocks)
    .where(or(and(eq(blocks.blockerId, a), eq(blocks.blockedId, b)), and(eq(blocks.blockerId, b), eq(blocks.blockedId, a))))
    .limit(1);
  return Boolean(row);
}

/** Load a conversation the user belongs to. */
async function loadConversation(userId: string, conversationId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return null;
  const [c] = await db
    .select({
      id: conversations.id,
      buyerId: conversations.buyerId,
      sellerId: conversations.sellerId,
      productId: conversations.productId,
      productTitle: products.title,
      productStatus: products.status,
      productDeleted: sql<boolean>`${products.deletedAt} IS NOT NULL`,
    })
    .from(conversations)
    .innerJoin(products, eq(products.id, conversations.productId))
    .where(and(eq(conversations.id, conversationId), or(eq(conversations.buyerId, userId), eq(conversations.sellerId, userId))));
  return c ?? null;
}

/** Buyer starts (or continues) a chat about a listing, optionally with an offer. */
export async function startConversationAction(input: { productId: string; message: string; offer?: string }): Promise<{ ok: true; conversationId: string } | Fail> {
  const guard = await chatGuard();
  if (!guard.ok) return guard;
  const me = guard.user;

  const parsedBody = body.safeParse(input.message);
  if (!parsedBody.success) return { ok: false, error: parsedBody.error.issues[0].message };
  let offerAmount: number | null = null;
  if (input.offer && input.offer.trim()) {
    const parsedOffer = amount.safeParse(input.offer.replace(/[₦,\s]/g, ""));
    if (!parsedOffer.success) return { ok: false, error: parsedOffer.error.issues[0].message };
    offerAmount = parsedOffer.data;
  }

  const [product] = await db
    .select({ id: products.id, sellerId: products.sellerId, title: products.title, status: products.status })
    .from(products)
    .where(and(eq(products.id, input.productId), isNull(products.deletedAt)));
  if (!product || product.status !== "active") return { ok: false, error: "This listing is no longer available." };
  if (product.sellerId === me.id) return { ok: false, error: "You can't message yourself about your own listing." };
  if (await isBlocked(me.id, product.sellerId)) return { ok: false, error: "You can't message this seller." };
  if (!(await consumeRateLimit(`chat-start:${me.id}`, 20, 60 * 60))) return { ok: false, error: "You've started a lot of chats. Try again later." };

  const conversationId = await db.transaction(async (tx) => {
    const [conv] = await tx
      .insert(conversations)
      .values({ productId: product.id, buyerId: me.id, sellerId: product.sellerId })
      .onConflictDoUpdate({ target: [conversations.productId, conversations.buyerId], set: { lastMessageAt: new Date() } })
      .returning({ id: conversations.id });
    await tx.insert(messages).values({ conversationId: conv.id, senderId: me.id, kind: "text", body: parsedBody.data });
    if (offerAmount) {
      await tx.insert(messages).values({
        conversationId: conv.id,
        senderId: me.id,
        kind: "offer",
        body: `Offered ${formatNaira(offerAmount)}`,
        offerAmount,
        offerStatus: "pending",
      });
    }
    await tx.update(conversations).set({ lastMessageAt: new Date(), buyerLastReadAt: new Date() }).where(eq(conversations.id, conv.id));
    await notify(tx, product.sellerId, {
      type: offerAmount ? "offer" : "message",
      title: offerAmount ? `New offer on "${product.title}"` : `New message about "${product.title}"`,
      body: offerAmount ? `${me.name.split(" ")[0]} offered ${formatNaira(offerAmount)}` : parsedBody.data.slice(0, 120),
      link: `/dashboard/messages/${conv.id}`,
    });
    return conv.id;
  });

  return { ok: true, conversationId };
}

export async function sendMessageAction(conversationId: string, text: string): Promise<{ ok: true; message: ChatMessage } | Fail> {
  const guard = await chatGuard();
  if (!guard.ok) return guard;
  const me = guard.user;
  const parsed = body.safeParse(text);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const c = await loadConversation(me.id, conversationId);
  if (!c) return { ok: false, error: "Conversation not found." };
  const otherId = c.buyerId === me.id ? c.sellerId : c.buyerId;
  if (await isBlocked(me.id, otherId)) return { ok: false, error: "You can't send messages in this chat." };
  if (!(await consumeRateLimit(`chat-send:${me.id}`, 40, 60))) return { ok: false, error: "You're sending messages too fast." };

  const [msg] = await db.transaction(async (tx) => {
    const inserted = await tx.insert(messages).values({ conversationId, senderId: me.id, kind: "text", body: parsed.data }).returning();
    const now = new Date();
    await tx
      .update(conversations)
      .set(c.buyerId === me.id ? { lastMessageAt: now, buyerLastReadAt: now } : { lastMessageAt: now, sellerLastReadAt: now })
      .where(eq(conversations.id, conversationId));
    return inserted;
  });
  // Chat replies don't fill the notification bell, but they DO ping the other person's phone.
  pushLater(otherId, { title: `${me.name.split(" ")[0]} sent you a message`, body: parsed.data.slice(0, 140), link: `/dashboard/messages/${conversationId}`, tag: `chat-${conversationId}` });
  return { ok: true, message: toChatMessage(msg) };
}

export async function makeOfferAction(conversationId: string, value: string): Promise<{ ok: true; message: ChatMessage } | Fail> {
  const guard = await chatGuard();
  if (!guard.ok) return guard;
  const me = guard.user;
  const parsed = amount.safeParse(value.replace(/[₦,\s]/g, ""));
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  const c = await loadConversation(me.id, conversationId);
  if (!c) return { ok: false, error: "Conversation not found." };
  if (c.buyerId !== me.id) return { ok: false, error: "Only the buyer can make an offer." };
  if (c.productStatus !== "active" || c.productDeleted) return { ok: false, error: "This listing is no longer available." };
  if (await isBlocked(me.id, c.sellerId)) return { ok: false, error: "You can't send messages in this chat." };
  if (!(await consumeRateLimit(`offer:${me.id}`, 15, 60 * 60))) return { ok: false, error: "Too many offers. Try again later." };

  const [msg] = await db.transaction(async (tx) => {
    // A new offer replaces any earlier pending one.
    await tx
      .update(messages)
      .set({ offerStatus: "withdrawn" })
      .where(and(eq(messages.conversationId, conversationId), eq(messages.kind, "offer"), eq(messages.offerStatus, "pending")));
    const inserted = await tx
      .insert(messages)
      .values({ conversationId, senderId: me.id, kind: "offer", body: `Offered ${formatNaira(parsed.data)}`, offerAmount: parsed.data, offerStatus: "pending" })
      .returning();
    const now = new Date();
    await tx.update(conversations).set({ lastMessageAt: now, buyerLastReadAt: now }).where(eq(conversations.id, conversationId));
    await notify(tx, c.sellerId, {
      type: "offer",
      title: `New offer on "${c.productTitle}"`,
      body: `${me.name.split(" ")[0]} offered ${formatNaira(parsed.data)}`,
      link: `/dashboard/messages/${conversationId}`,
    });
    return inserted;
  });
  return { ok: true, message: toChatMessage(msg) };
}

export async function respondToOfferAction(messageId: string, decision: "accepted" | "declined"): Promise<{ ok: true } | Fail> {
  const guard = await chatGuard();
  if (!guard.ok) return guard;
  const me = guard.user;
  if (!["accepted", "declined"].includes(decision)) return { ok: false, error: "Invalid choice." };

  const [offer] = await db.select().from(messages).where(eq(messages.id, messageId));
  if (!offer || offer.kind !== "offer") return { ok: false, error: "Offer not found." };
  const c = await loadConversation(me.id, offer.conversationId);
  if (!c || c.sellerId !== me.id) return { ok: false, error: "Only the seller can respond to this offer." };
  if (offer.offerStatus !== "pending") return { ok: false, error: "This offer has already been answered." };

  const amountText = formatNaira(offer.offerAmount ?? 0);
  await db.transaction(async (tx) => {
    await tx.update(messages).set({ offerStatus: decision }).where(eq(messages.id, messageId));
    await tx.insert(messages).values({
      conversationId: c.id,
      senderId: me.id,
      kind: "system",
      body: decision === "accepted" ? `Offer of ${amountText} accepted. Pay through CampusCycle to stay protected, then agree where to meet.` : `Offer of ${amountText} declined.`,
    });
    const now = new Date();
    await tx.update(conversations).set({ lastMessageAt: now, sellerLastReadAt: now }).where(eq(conversations.id, c.id));
    await notify(tx, c.buyerId, {
      type: "offer",
      title: decision === "accepted" ? `Your offer was accepted 🎉` : "Your offer was declined",
      body: `${amountText} for "${c.productTitle}"`,
      link: `/dashboard/messages/${c.id}`,
    });
  });
  return { ok: true };
}

/** Polling endpoint: new messages since `afterIso`, and marks the chat as read. */
export async function pollConversationAction(
  conversationId: string,
  afterIso: string
): Promise<{ ok: true; messages: ChatMessage[]; offers: { id: string; status: ChatMessage["offerStatus"] }[] } | Fail> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const c = await loadConversation(guard.user.id, conversationId);
  if (!c) return { ok: false, error: "Conversation not found." };

  const after = new Date(afterIso);
  const [fresh, offers] = await Promise.all([
    getMessagesAfter(conversationId, Number.isNaN(after.getTime()) ? new Date(0) : after),
    db
      .select({ id: messages.id, status: messages.offerStatus })
      .from(messages)
      .where(and(eq(messages.conversationId, conversationId), eq(messages.kind, "offer"))),
  ]);
  await markRead(guard.user.id, c);
  return { ok: true, messages: fresh, offers };
}

async function markRead(userId: string, c: { id: string; buyerId: string }) {
  const now = new Date();
  await db
    .update(conversations)
    .set(c.buyerId === userId ? { buyerLastReadAt: now } : { sellerLastReadAt: now })
    .where(eq(conversations.id, c.id));
  // Clear notifications that point at this chat.
  await db
    .update(notifications)
    .set({ readAt: now })
    .where(and(eq(notifications.userId, userId), eq(notifications.link, `/dashboard/messages/${c.id}`), isNull(notifications.readAt)));
}

export async function markConversationReadAction(conversationId: string): Promise<void> {
  const guard = await guardAction("user");
  if (!guard.ok) return;
  const c = await loadConversation(guard.user.id, conversationId);
  if (c) await markRead(guard.user.id, c);
}

export async function setBlockAction(conversationId: string, block: boolean): Promise<{ ok: true; message: string } | Fail> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const c = await loadConversation(guard.user.id, conversationId);
  if (!c) return { ok: false, error: "Conversation not found." };
  const otherId = c.buyerId === guard.user.id ? c.sellerId : c.buyerId;
  if (block) {
    await db.insert(blocks).values({ blockerId: guard.user.id, blockedId: otherId }).onConflictDoNothing();
  } else {
    await db.delete(blocks).where(and(eq(blocks.blockerId, guard.user.id), eq(blocks.blockedId, otherId)));
  }
  revalidatePath(`/dashboard/messages/${conversationId}`);
  return { ok: true, message: block ? "User blocked. They can't message you." : "User unblocked." };
}

const reportUserSchema = z.object({
  reason: z.enum(["scam", "harassment", "spam", "offensive", "other"]),
  details: z.string().trim().max(1000).optional().default(""),
});

export async function reportUserAction(conversationId: string, input: { reason: string; details?: string }): Promise<{ ok: true; message: string } | Fail> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = reportUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a reason." };
  const c = await loadConversation(guard.user.id, conversationId);
  if (!c) return { ok: false, error: "Conversation not found." };
  if (!(await consumeRateLimit(`report:${guard.user.id}`, 10, 24 * 60 * 60))) return { ok: false, error: "Too many reports today." };
  const otherId = c.buyerId === guard.user.id ? c.sellerId : c.buyerId;
  await db.insert(reports).values({
    reporterId: guard.user.id,
    reportedUserId: otherId,
    productId: c.productId,
    reason: parsed.data.reason,
    details: parsed.data.details ? `[From chat] ${parsed.data.details}` : "[From chat]",
  });
  return { ok: true, message: "Thanks. Our team will review this conversation." };
}

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

export async function getUnreadCountsAction(): Promise<{ messages: number; notifications: number } | null> {
  const guard = await guardAction("user");
  if (!guard.ok) return null;
  return getUnreadCounts(guard.user.id);
}

export async function markAllNotificationsReadAction(): Promise<void> {
  const guard = await guardAction("user");
  if (!guard.ok) return;
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, guard.user.id), isNull(notifications.readAt)));
  revalidatePath("/dashboard/notifications");
}

export async function markNotificationReadAction(id: string): Promise<void> {
  const guard = await guardAction("user");
  if (!guard.ok || !/^[0-9a-f-]{36}$/i.test(id)) return;
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.id, id), eq(notifications.userId, guard.user.id)));
}
