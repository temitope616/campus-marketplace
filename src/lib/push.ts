import "server-only";
import { eq, inArray } from "drizzle-orm";
import webpush from "web-push";
import { db } from "@/db";
import { pushSubscriptions, user } from "@/db/schema";
import { VAPID_PUBLIC_KEY } from "./push-public";

/**
 * Web Push ("outside" notifications): shows a phone/laptop notification even when CampusCycle
 * isn't open. Free — uses the browser's own push service (Google/Apple/Mozilla) with VAPID keys.
 * Needs VAPID_PRIVATE_KEY on the server; without it, pushes are silently skipped.
 */
export type PushMessage = { title: string; body?: string; link?: string; tag?: string };

let configured: boolean | null = null;
function ready() {
  if (configured !== null) return configured;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!privateKey) return (configured = false);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:support@campuscycle.app", VAPID_PUBLIC_KEY, privateKey);
  return (configured = true);
}

export const isPushConfigured = () => ready();

/** Send to every device the user turned notifications on for. Never throws. */
export async function sendPushToUser(userId: string, msg: PushMessage) {
  if (!ready()) return;
  try {
    const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
    if (subs.length === 0) return;
    const payload = JSON.stringify({ title: msg.title, body: msg.body ?? "", link: msg.link ?? "/dashboard/notifications", tag: msg.tag });
    const dead: string[] = [];
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, urgency: "high" });
        } catch (error) {
          const code = (error as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) dead.push(s.id); // device unsubscribed / expired
          else console.error("push failed", code);
        }
      })
    );
    if (dead.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, dead));
  } catch (error) {
    console.error("sendPushToUser", error);
  }
}

/** Alert every admin (new verification to review, listing waiting for approval, new sign-up…). */
export async function sendPushToAdmins(msg: PushMessage) {
  if (!ready()) return;
  const admins = await db.select({ id: user.id }).from(user).where(inArray(user.role, ["admin", "super_admin"]));
  await Promise.all(admins.map((a) => sendPushToUser(a.id, msg)));
}
