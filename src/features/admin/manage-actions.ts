"use server";

import { revalidatePath, updateTag } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { payments, platformSettings, products, profiles, reports, session, studentVerifications, user, walletEntries, wallets, withdrawals } from "@/db/schema";
import { deleteAsset } from "@/lib/cloudinary";
import { formatKobo } from "@/lib/money";
import { notify, writeAudit } from "@/lib/audit";
import { guardAction } from "@/lib/session";

type Result = { ok: true; message: string } | { ok: false; error: string };

const naira = z.coerce.number().min(0).max(10_000_000).transform((n) => Math.round(n * 100));
const percent = z.coerce.number().min(0).max(100);

const settingsSchema = z.object({
  commissionType: z.enum(["percent", "fixed"]),
  commissionRate: percent,
  commissionFixed: naira,
  deliveryEarningType: z.enum(["percent", "fixed"]),
  deliveryEarningRate: percent,
  deliveryEarningFixed: naira,
  marketplacePaymentsEnabled: z.boolean(),
  listingApprovalRequired: z.boolean(),
  withdrawalsRequireApproval: z.boolean(),
  autoReleaseDays: z.coerce.number().int().min(1).max(30),
  minWithdrawal: naira,
  maxImagesPerListing: z.coerce.number().int().min(1).max(10),
  contactEmail: z.union([z.literal(""), z.email()]),
  contactPhone: z.string().trim().max(30),
  chowdeckAutoTopUp: z.boolean(),
  chowdeckTopUpThreshold: naira,
  chowdeckTopUpAmount: naira.refine((k) => k >= 10_000, "The top-up amount must be at least ₦100."),
});

/** Fees and platform switches. Super admin only; every change is audited with before/after values. */
export async function updateSettingsAction(input: z.input<typeof settingsSchema>): Promise<Result> {
  const guard = await guardAction("super-admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the values." };
  const d = parsed.data;

  const [before] = await db.select().from(platformSettings).where(eq(platformSettings.id, 1));
  const values = {
    commissionType: d.commissionType,
    commissionRate: d.commissionRate.toFixed(2),
    commissionFixedKobo: d.commissionFixed,
    deliveryEarningType: d.deliveryEarningType,
    deliveryEarningRate: d.deliveryEarningRate.toFixed(2),
    deliveryEarningFixedKobo: d.deliveryEarningFixed,
    marketplacePaymentsEnabled: d.marketplacePaymentsEnabled,
    listingApprovalRequired: true, // always on: every listing is approved by an admin
    withdrawalsRequireApproval: d.withdrawalsRequireApproval,
    autoReleaseDays: d.autoReleaseDays,
    minWithdrawalKobo: Math.max(d.minWithdrawal, 10_000),
    maxImagesPerListing: d.maxImagesPerListing,
    contactEmail: d.contactEmail || null,
    contactPhone: d.contactPhone || null,
    chowdeckAutoTopUp: d.chowdeckAutoTopUp,
    chowdeckTopUpThresholdKobo: d.chowdeckTopUpThreshold,
    chowdeckTopUpAmountKobo: d.chowdeckTopUpAmount,
    updatedBy: guard.user.id,
  };

  await db.transaction(async (tx) => {
    await tx.insert(platformSettings).values({ id: 1, ...values }).onConflictDoUpdate({ target: platformSettings.id, set: values });
    await writeAudit(tx, guard.user, { action: "settings.update", targetTable: "platform_settings", targetId: "1", before, after: values });
  });
  updateTag("settings");
  updateTag("listings");
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Settings saved. New fees apply to new orders immediately." };
}

const suspendSchema = z.object({
  userId: z.string().min(1),
  action: z.enum(["suspend", "ban", "reactivate"]),
  days: z.coerce.number().int().min(1).max(365).optional(),
  reason: z.string().trim().max(300).optional().default(""),
});

export async function moderateUserAction(input: z.input<typeof suspendSchema>): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = suspendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const d = parsed.data;
  if (d.userId === guard.user.id) return { ok: false, error: "You can't do this to your own account." };
  if (d.action !== "reactivate" && d.reason.length < 5) return { ok: false, error: "Give a reason (at least 5 characters)." };

  const [target] = await db.select().from(user).where(eq(user.id, d.userId));
  if (!target) return { ok: false, error: "User not found." };
  if (target.role !== "user" && !guard.user.isSuperAdmin) return { ok: false, error: "Only the super admin can moderate admins." };

  const banExpires = d.action === "suspend" ? new Date(Date.now() + (d.days ?? 7) * 86_400_000) : null;
  await db.transaction(async (tx) => {
    await tx
      .update(user)
      .set(d.action === "reactivate" ? { banned: false, banReason: null, banExpires: null } : { banned: true, banReason: d.reason, banExpires })
      .where(eq(user.id, target.id));
    if (d.action !== "reactivate") await tx.delete(session).where(eq(session.userId, target.id)); // sign them out everywhere
    await writeAudit(tx, guard.user, {
      action: `user.${d.action}`,
      targetTable: "user",
      targetId: target.id,
      before: { banned: target.banned, banExpires: target.banExpires },
      after: { banned: d.action !== "reactivate", banExpires },
      reason: d.reason || null,
    });
  });
  updateTag("listings"); // their listings hide/show
  revalidatePath("/admin/users");
  return { ok: true, message: d.action === "reactivate" ? "Account reactivated." : d.action === "ban" ? "User banned." : `User suspended for ${d.days ?? 7} days.` };
}

export async function resolveReportAction(input: { id: string; outcome: "resolved" | "dismissed"; note: string; removeListing?: boolean }): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!/^[0-9a-f-]{36}$/i.test(input.id)) return { ok: false, error: "Invalid report." };
  if (input.note.trim().length < 3) return { ok: false, error: "Add a short note." };

  const [report] = await db.select().from(reports).where(eq(reports.id, input.id));
  if (!report || !["open", "reviewing"].includes(report.status)) return { ok: false, error: "This report is already closed." };

  await db.transaction(async (tx) => {
    await tx.update(reports).set({ status: input.outcome, resolutionNote: input.note.trim(), resolvedBy: guard.user.id, resolvedAt: new Date() }).where(eq(reports.id, report.id));
    if (input.removeListing && report.productId) {
      const [p] = await tx.update(products).set({ status: "removed", rejectionReason: input.note.trim() }).where(eq(products.id, report.productId)).returning({ sellerId: products.sellerId, title: products.title });
      if (p) await notify(tx, p.sellerId, { type: "listing_removed", title: `"${p.title}" was removed`, body: input.note.trim(), link: "/dashboard/listings" });
    }
    await writeAudit(tx, guard.user, { action: `report.${input.outcome}`, targetTable: "reports", targetId: report.id, after: { removeListing: Boolean(input.removeListing) }, reason: input.note });
  });
  if (input.removeListing) updateTag("listings");
  revalidatePath("/admin/reports");
  return { ok: true, message: input.removeListing ? "Report resolved and listing removed." : "Report closed." };
}

const deleteUserSchema = z.object({ userId: z.string().min(1), reason: z.string().trim().min(3, "Give a short reason").max(300) });

/**
 * Permanently delete a user account (admin only). Their listings, messages, favourites and
 * verification requests go with it (ON DELETE CASCADE). Blocked while money is involved:
 * a wallet balance, an open order, or a withdrawal in progress — settle those first.
 */
export async function deleteUserAction(input: z.input<typeof deleteUserSchema>): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = deleteUserSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request." };
  const { userId, reason } = parsed.data;
  if (userId === guard.user.id) return { ok: false, error: "You can't delete your own account here." };

  const [target] = await db.select().from(user).where(eq(user.id, userId));
  if (!target) return { ok: false, error: "User not found." };
  if (target.role !== "user") return { ok: false, error: "Admin accounts can't be deleted. Remove their admin role first." };

  const [money] = await db.execute<{ balance: number; open_orders: number; open_withdrawals: number }>(sql`
    SELECT
      COALESCE((SELECT balance_kobo FROM wallets WHERE user_id = ${userId}), 0)::int AS balance,
      (SELECT count(*)::int FROM transactions WHERE (buyer_id = ${userId} OR seller_id = ${userId}) AND status IN ('paid', 'disputed')) AS open_orders,
      (SELECT count(*)::int FROM withdrawals WHERE user_id = ${userId} AND status IN ('pending', 'processing')) AS open_withdrawals
  `);
  if (money.balance > 0) return { ok: false, error: `This user still has ${formatKobo(money.balance)} in their wallet. Ban them instead, or ask them to withdraw first.` };
  if (money.open_orders > 0) return { ok: false, error: "This user has an open order. Settle it in Orders first." };
  if (money.open_withdrawals > 0) return { ok: false, error: "This user has a withdrawal in progress. Wait for it to finish." };

  const [profile] = await db.select({ selfie: profiles.signupSelfiePublicId }).from(profiles).where(eq(profiles.userId, userId));
  const docs = await db.select({ doc: studentVerifications.documentPublicId, selfie: studentVerifications.selfiePublicId }).from(studentVerifications).where(eq(studentVerifications.userId, userId));

  await db.transaction(async (tx) => {
    await writeAudit(tx, guard.user, {
      action: "user.delete",
      targetTable: "user",
      targetId: userId,
      before: { name: target.name, email: target.email, createdAt: target.createdAt },
      reason,
    });
    // Zero-balance money history: ledger rows → withdrawals → payments → wallet, then the user (cascades the rest).
    await tx.delete(walletEntries).where(eq(walletEntries.userId, userId));
    await tx.delete(withdrawals).where(eq(withdrawals.userId, userId));
    await tx.delete(payments).where(eq(payments.userId, userId));
    await tx.delete(wallets).where(eq(wallets.userId, userId));
    await tx.delete(user).where(eq(user.id, userId));
  });

  // Private photos are no longer needed.
  for (const id of [profile?.selfie, ...docs.flatMap((d) => [d.doc, d.selfie])]) if (id) await deleteAsset("verification", id);

  updateTag("listings");
  revalidatePath("/admin", "layout");
  return { ok: true, message: `${target.name}'s account was deleted.` };
}
