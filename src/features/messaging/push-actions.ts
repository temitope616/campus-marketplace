"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { sendPushToUser } from "@/lib/push";
import { guardAction } from "@/lib/session";

const subscriptionSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(5).max(100) }),
});

/** Save this browser's push subscription for the signed-in user (re-saving moves it to them). */
export async function savePushSubscriptionAction(input: unknown, userAgent = ""): Promise<{ ok: boolean; error?: string }> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "This browser gave an invalid subscription." };
  const s = parsed.data;
  await db
    .insert(pushSubscriptions)
    .values({ userId: guard.user.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, userAgent: userAgent.slice(0, 300) || null })
    .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId: guard.user.id, p256dh: s.keys.p256dh, auth: s.keys.auth } });
  await sendPushToUser(guard.user.id, { title: "Notifications are on 🎉", body: "You'll get messages, offers and order updates here, even when CampusCycle is closed.", link: "/dashboard", tag: "welcome" });
  return { ok: true };
}

export async function removePushSubscriptionAction(endpoint: string): Promise<void> {
  const guard = await guardAction("user");
  if (!guard.ok) return;
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, guard.user.id)));
}
