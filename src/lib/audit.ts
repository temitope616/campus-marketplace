import "server-only";
import type { db } from "@/db";
import { adminAuditLogs, notifications } from "@/db/schema";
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

/** Create an in-app notification for a user. */
export async function notify(
  tx: Tx,
  userId: string,
  n: { type: NotificationType; title: string; body?: string; link?: string }
) {
  await tx.insert(notifications).values({ userId, type: n.type, title: n.title, body: n.body ?? null, link: n.link ?? null });
}
