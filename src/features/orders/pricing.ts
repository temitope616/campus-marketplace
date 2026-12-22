import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";

/** The unit price this buyer pays: the listing price, or an offer the seller accepted. */
export async function priceFor(buyerId: string, productId: string, listPrice: number, offerId: string) {
  if (!offerId) return listPrice;
  const [offer] = await db
    .select({ amount: messages.offerAmount })
    .from(messages)
    .innerJoin(conversations, eq(conversations.id, messages.conversationId))
    .where(
      and(
        eq(messages.id, offerId),
        eq(messages.kind, "offer"),
        eq(messages.offerStatus, "accepted"),
        eq(messages.senderId, buyerId),
        eq(conversations.buyerId, buyerId),
        eq(conversations.productId, productId)
      )
    );
  return offer?.amount ?? listPrice;
}
