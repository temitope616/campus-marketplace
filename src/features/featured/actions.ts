"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { featuredListings, featuredPackages, payments, products } from "@/db/schema";
import { notify, writeAudit } from "@/lib/audit";
import { formatKobo } from "@/lib/money";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";
import { InsufficientFundsError, moveMoney } from "@/features/wallet/ledger";

type Result = { ok: true; message: string; until: string } | { ok: false; error: string };

/**
 * Pay for a featured-listing package from the seller's wallet.
 * One database transaction: debit wallet → record payment → record promotion → extend featuredUntil.
 * Buying again while a promotion is running EXTENDS it rather than overlapping.
 */
export async function buyFeatureAction(productId: string, packageId: string): Promise<Result> {
  const guard = await guardAction("verified-student");
  if (!guard.ok) return { ok: false, error: guard.error };
  const me = guard.user;
  const ids = z.object({ productId: z.uuid(), packageId: z.uuid() }).safeParse({ productId, packageId });
  if (!ids.success) return { ok: false, error: "Invalid request." };
  if (!(await consumeRateLimit(`feature:${me.id}`, 10, 60 * 60))) return { ok: false, error: "Too many attempts. Try again later." };

  try {
    const until = await db.transaction(async (tx) => {
      const [pkg] = await tx.select().from(featuredPackages).where(and(eq(featuredPackages.id, packageId), eq(featuredPackages.isActive, true)));
      if (!pkg) throw new UserError("That package is no longer available.");

      const [listing] = await tx
        .select({ id: products.id, title: products.title, status: products.status, featuredUntil: products.featuredUntil })
        .from(products)
        .where(and(eq(products.id, productId), eq(products.sellerId, me.id), isNull(products.deletedAt)))
        .for("update");
      if (!listing) throw new UserError("Listing not found.");
      if (listing.status !== "active") throw new UserError("Only live listings can be promoted.");

      const now = new Date();
      const startsAt = listing.featuredUntil && listing.featuredUntil > now ? listing.featuredUntil : now;
      const endsAt = new Date(startsAt.getTime() + pkg.durationDays * 24 * 60 * 60 * 1000);

      const [payment] = await tx
        .insert(payments)
        .values({
          userId: me.id,
          purpose: "featured_listing",
          reference: `wallet_feat_${randomUUID()}`,
          amountKobo: pkg.priceKobo,
          status: "success",
          channel: "wallet",
          productId: listing.id,
          packageId: pkg.id,
          paidAt: now,
          fulfilledAt: now,
        })
        .returning({ id: payments.id });

      await moveMoney(tx, {
        userId: me.id,
        amountKobo: -pkg.priceKobo,
        type: "featured",
        description: `${pkg.name} for “${listing.title}”`,
        paymentId: payment.id,
      });

      await tx.insert(featuredListings).values({ productId: listing.id, packageId: pkg.id, paymentId: payment.id, startsAt, endsAt });
      await tx.update(products).set({ featuredUntil: endsAt }).where(eq(products.id, listing.id));
      await notify(tx, me.id, {
        type: "payment_success",
        title: "Your listing is now featured",
        body: `“${listing.title}” is promoted until ${endsAt.toLocaleDateString("en-NG", { day: "numeric", month: "short" })}. ${formatKobo(pkg.priceKobo)} was paid from your wallet.`,
        link: `/listings/${listing.id}`,
      });
      return endsAt;
    });

    updateTag("listings");
    revalidatePath("/dashboard/listings");
    revalidatePath("/dashboard/wallet");
    return { ok: true, message: "Your listing is now featured.", until: until.toISOString() };
  } catch (error) {
    if (error instanceof InsufficientFundsError) return { ok: false, error: "Not enough money in your wallet. Top up first." };
    if (error instanceof UserError) return { ok: false, error: error.message };
    console.error("buyFeatureAction", error);
    return { ok: false, error: "Something went wrong. You weren't charged." };
  }
}

class UserError extends Error {}

const packageSchema = z.object({
  id: z.uuid(),
  priceNaira: z.number().int().min(100, "Minimum price is ₦100").max(100_000),
  durationDays: z.number().int().min(1).max(90),
  isActive: z.boolean(),
});

/** Super admin: change a featured package's price, length or availability. */
export async function updatePackageAction(input: z.input<typeof packageSchema>): Promise<{ ok: true } | { ok: false; error: string }> {
  const guard = await guardAction("super-admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = packageSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const v = parsed.data;

  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(featuredPackages).where(eq(featuredPackages.id, v.id));
    if (!before) return;
    const name = `${v.durationDays}-day boost`;
    await tx
      .update(featuredPackages)
      .set({ priceKobo: v.priceNaira * 100, durationDays: v.durationDays, isActive: v.isActive, name })
      .where(eq(featuredPackages.id, v.id));
    await writeAudit(tx, guard.user, {
      action: "featured_package.update",
      targetTable: "featured_packages",
      targetId: v.id,
      before: { priceKobo: before.priceKobo, durationDays: before.durationDays, isActive: before.isActive },
      after: { priceKobo: v.priceNaira * 100, durationDays: v.durationDays, isActive: v.isActive },
    });
  });
  revalidatePath("/admin/settings");
  return { ok: true };
}
