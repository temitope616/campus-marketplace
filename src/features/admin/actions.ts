"use server";

import { revalidatePath, updateTag } from "next/cache";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { products, profiles, studentVerifications, transactions } from "@/db/schema";
import { writeAudit, notify } from "@/lib/audit";
import { deleteAsset } from "@/lib/cloudinary";
import { guardAction } from "@/lib/session";

type Result = { ok: true; message: string } | { ok: false; error: string };

const decisionSchema = z.object({
  id: z.uuid(),
  decision: z.enum(["approve", "reject"]),
  note: z.string().trim().max(500).optional().default(""),
});

export async function reviewVerificationAction(input: { id: string; decision: "approve" | "reject"; note?: string }): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const { id, decision, note } = parsed.data;
  if (decision === "reject" && note.length < 5) return { ok: false, error: "Tell the student why (at least 5 characters)." };

  const [request] = await db.select().from(studentVerifications).where(eq(studentVerifications.id, id));
  if (!request) return { ok: false, error: "Request not found." };
  if (request.status !== "pending") return { ok: false, error: "This request has already been reviewed." };

  if (decision === "approve") {
    const [taken] = await db
      .select({ userId: profiles.userId })
      .from(profiles)
      .where(and(eq(profiles.matricNumber, request.matricNumber), ne(profiles.userId, request.userId)));
    if (taken) return { ok: false, error: "Another verified account already uses this matric number. Reject this request." };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(studentVerifications)
      .set({ status: decision === "approve" ? "approved" : "rejected", reviewNote: note || null, reviewedBy: guard.user.id, reviewedAt: new Date() })
      .where(eq(studentVerifications.id, id));
    await tx
      .update(profiles)
      .set(
        decision === "approve"
          ? { verificationStatus: "verified", verifiedAt: new Date(), matricNumber: request.matricNumber }
          : { verificationStatus: "rejected" }
      )
      .where(eq(profiles.userId, request.userId));
    await writeAudit(tx, guard.user, {
      action: decision === "approve" ? "verification.approve" : "verification.reject",
      targetTable: "student_verifications",
      targetId: id,
      before: { status: "pending" },
      after: { status: decision === "approve" ? "approved" : "rejected", matricNumber: request.matricNumber },
      reason: note || null,
    });
    await notify(tx, request.userId, decision === "approve"
      ? { type: "verification_approved", title: "You're verified!", body: "You can now list items for sale on CampusCycle.", link: "/sell" }
      : { type: "verification_rejected", title: "Verification not approved", body: note, link: "/dashboard/profile#verification" });
  });

  // Privacy: the ID photo is only needed for the review, so it is deleted afterwards.
  await deleteAsset("verification", request.documentPublicId);
  if (request.selfiePublicId) await deleteAsset("verification", request.selfiePublicId);
  updateTag("listings"); // seller badge appears on their listings
  revalidatePath("/admin", "layout");
  return { ok: true, message: decision === "approve" ? "Student verified." : "Request rejected." };
}

export async function reviewListingAction(input: { id: string; decision: "approve" | "reject"; note?: string }): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid request." };
  const { id, decision, note } = parsed.data;
  if (decision === "reject" && note.length < 5) return { ok: false, error: "Tell the seller why (at least 5 characters)." };

  const [listing] = await db.select().from(products).where(eq(products.id, id));
  if (!listing || listing.deletedAt) return { ok: false, error: "Listing not found." };
  if (listing.status !== "pending") return { ok: false, error: "This listing isn't waiting for review." };

  await db.transaction(async (tx) => {
    await tx
      .update(products)
      .set(
        decision === "approve"
          ? { status: "active", publishedAt: listing.publishedAt ?? new Date(), rejectionReason: null }
          : { status: "rejected", rejectionReason: note }
      )
      .where(eq(products.id, id));
    await writeAudit(tx, guard.user, {
      action: decision === "approve" ? "product.approve" : "product.reject",
      targetTable: "products",
      targetId: id,
      before: { status: listing.status },
      after: { status: decision === "approve" ? "active" : "rejected" },
      reason: note || null,
    });
    await notify(tx, listing.sellerId, decision === "approve"
      ? { type: "listing_approved", title: `"${listing.title}" is live`, body: "Students can now find and message you about it.", link: `/listings/${id}` }
      : { type: "listing_rejected", title: `"${listing.title}" wasn't approved`, body: note, link: `/dashboard/listings/${id}/edit` });
  });

  updateTag("listings");
  revalidatePath("/admin", "layout");
  return { ok: true, message: decision === "approve" ? "Listing approved and live." : "Listing rejected." };
}

/** Admin deletes any listing. Soft delete, so chats and order history still make sense. */
export async function adminDeleteListingAction(input: { id: string; reason: string }): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = z.object({ id: z.uuid(), reason: z.string().trim().min(3, "Add a short reason.").max(500) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid request." };
  const { id, reason } = parsed.data;

  const [open] = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.productId, id), inArray(transactions.status, ["paid", "disputed"])))
    .limit(1);
  if (open) return { ok: false, error: "This item has a paid order in progress. Resolve the order first (Orders & disputes)." };

  const done = await db.transaction(async (tx) => {
    const [p] = await tx
      .update(products)
      .set({ status: "removed", deletedAt: new Date(), rejectionReason: reason })
      .where(and(eq(products.id, id), isNull(products.deletedAt)))
      .returning({ sellerId: products.sellerId, title: products.title, status: products.status });
    if (!p) return false;
    await writeAudit(tx, guard.user, { action: "listing.delete", targetTable: "products", targetId: id, after: { status: "removed" }, reason });
    if (p.sellerId !== guard.user.id) {
      await notify(tx, p.sellerId, { type: "listing_removed", title: `"${p.title}" was removed`, body: reason, link: "/dashboard/listings" });
    }
    return true;
  });
  if (!done) return { ok: false, error: "Listing not found or already deleted." };

  updateTag("listings");
  revalidatePath("/admin/listings");
  return { ok: true, message: "Listing deleted." };
}
