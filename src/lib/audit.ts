import "server-only";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLogs, notifications, user } from "@/db/schema";
import { after } from "next/server";
import { sendPushToAdmins, sendPushToUser, type PushMessage } from "./push";
import type { CurrentUser } from "./session";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Record an admin action. Call INSIDE the same transaction as the change itself. */
export async function writeAudit(
  tx: Tx,
  actor: Pick<CurrentUser, "id" | "email">,
  entry: { action: string; targetTable: string; targetId: string; before?: unknown; after?: unknown; reason?: string | null }
) {
  await tx.insert(adminAuditLogs).values({
    actorId: actor.id,
    actorEmail: actor.email,
    action: entry.action,
    targetTable: entry.targetTable,
    targetId: entry.targetId,
    before: entry.before ?? null,
    after: entry.after ?? null,
    reason: entry.reason ?? null,
  });
}

type NotificationType = (typeof notifications.$inferInsert)["type"];

/** Send a phone/laptop push once the current request has finished (i.e. after the transaction committed). */
export function pushLater(userId: string, msg: PushMessage) {
  try {
    after(() => sendPushToUser(userId, msg));
  } catch {
    void sendPushToUser(userId, msg); // outside a request (scripts): send straight away
  }
}

/**
 * Alert every admin after the current request: saved as an in-app notification (so it's never lost,
 * even without phone notifications on) and pushed to their devices.
 */
export function pushAdminsLater(msg: PushMessage) {
  try {
    after(() => alertAdmins(msg));
  } catch {
    void alertAdmins(msg); // outside a request (scripts): send straight away
  }
}

async function alertAdmins(msg: PushMessage) {
  try {
    const admins = await db.select({ id: user.id }).from(user).where(inArray(user.role, ["admin", "super_admin"]));
    if (admins.length > 0) {
      await db.insert(notifications).values(admins.map((a) => ({ userId: a.id, type: "system" as const, title: msg.title, body: msg.body ?? null, link: msg.link ?? null })));
    }
  } catch (error) {
    console.error("Couldn't save the admin alert", msg.title, error);
  }
  await sendPushToAdmins(msg);
}

/** Create an in-app notification for a user — and push it to their devices so they see it even when the site is closed. */
export async function notify(
  tx: Tx,
  userId: string,
  n: { type: NotificationType; title: string; body?: string; link?: string }
) {
  await tx.insert(notifications).values({ userId, type: n.type, title: n.title, body: n.body ?? null, link: n.link ?? null });
  pushLater(userId, { title: n.title, body: n.body, link: n.link, tag: n.link });
}
