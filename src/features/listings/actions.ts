"use server";

import { redirect } from "next/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { campusLocations, categories, favourites, productImages, products, reports } from "@/db/schema";
import { deleteAsset, verifyUploadedAsset } from "@/lib/cloudinary";
import { formError, formSuccess, formValues, fromZodError, type FormState } from "@/lib/form-state";
import { slugify } from "@/lib/format";
import { pushAdminsLater } from "@/lib/audit";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";
import { getPlatformSettings } from "@/features/settings/queries";
import { listingSchema, reportSchema, type ListingInput } from "./schemas";

type Result = { ok: true; message?: string } | { ok: false; error: string };

/** Check category/location exist and every photo is a real upload by this user. */
async function validateReferences(userId: string, data: ListingInput, alreadyVerified: string[] = []) {
  const settings = await getPlatformSettings();
  if (data.images.length > settings.maxImagesPerListing) {
    return { error: `You can add up to ${settings.maxImagesPerListing} photos.` } as const;
  }
  if (new Set(data.images).size !== data.images.length) return { error: "The same photo was added twice." } as const;

  const [category] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, data.categoryId), eq(categories.isActive, true)));
  if (!category) return { error: "Choose a valid category." } as const;

  if (data.locationId) {
    const [loc] = await db
      .select({ id: campusLocations.id })
      .from(campusLocations)
      .where(and(eq(campusLocations.id, data.locationId), eq(campusLocations.isActive, true)));
    if (!loc) return { error: "Choose a valid location." } as const;
  }

  const verified: { publicId: string; secureUrl: string; width: number; height: number }[] = [];
  for (const publicId of data.images) {
    if (alreadyVerified.includes(publicId)) {
      verified.push({ publicId, secureUrl: "", width: 0, height: 0 });
      continue;
    }
    const asset = await verifyUploadedAsset("listing", userId, publicId);
    if (!asset) return { error: "One of the photos couldn't be used. Remove it and upload it again." } as const;
    verified.push(asset);
  }
  return { settings, verified } as const;
}

export async function createListingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardAction("verified-student");
  if (!guard.ok) return formError(guard.error, formValues(formData));
  const user = guard.user;

  const values = formValues(formData);
  const parsed = listingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error, values);
  const data = parsed.data;

  // Verified students can list unlimited items. This only stops bots (60+ new listings in one hour).
  if (!(await consumeRateLimit(`listing-create:${user.id}`, 60, 60 * 60))) {
    return formError("You're creating listings very fast. Please wait a few minutes and try again.", values);
  }

  const checked = await validateReferences(user.id, data);
  if ("error" in checked) return formError(checked.error ?? "Invalid listing.", values);

  const submit = data.intent === "submit";
  const goesLive = submit && !checked.settings.listingApprovalRequired;
  const status = !submit ? "draft" : goesLive ? "active" : "pending";

  const [created] = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(products)
      .values({
        sellerId: user.id,
        universityId: sql`(SELECT university_id FROM profiles WHERE user_id = ${user.id})`,
        categoryId: data.categoryId,
        locationId: data.locationId,
        title: data.title,
        slug: slugify(data.title),
        description: data.description,
        price: data.price,
        quantity: data.quantity,
        condition: data.condition,
        isNegotiable: Boolean(data.isNegotiable),
        contactPreference: data.contactPreference,
        chowdeckDelivery: Boolean(data.chowdeckDelivery),
        status,
        publishedAt: goesLive ? new Date() : null,
      })
      .returning({ id: products.id });
    await tx.insert(productImages).values(
      checked.verified.map((img, position) => ({
        productId: inserted[0].id,
        publicId: img.publicId,
        url: img.secureUrl,
        width: img.width || null,
        height: img.height || null,
        position,
      }))
    );
    return inserted;
  });

  if (goesLive) updateTag("listings");
  if (status === "pending") pushAdminsLater({ title: "Listing waiting for approval", body: `${user.name}: ${data.title}`, link: "/admin/listings", tag: "admin-listings" });
  revalidatePath("/dashboard/listings");
  redirect(`/dashboard/listings?created=${status}&id=${created.id}`);
}

export async function updateListingAction(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardAction("verified-student");
  if (!guard.ok) return formError(guard.error, formValues(formData));
  const user = guard.user;

  const values = formValues(formData);
  const parsed = listingSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error, values);
  const data = parsed.data;

  const [existing] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.sellerId, user.id), isNull(products.deletedAt)));
  if (!existing || existing.status === "removed") return formError("This listing can't be edited.", values);

  const oldImages = (
    await db.select({ publicId: productImages.publicId, url: productImages.url, width: productImages.width, height: productImages.height })
      .from(productImages).where(eq(productImages.productId, id))
  );
  const checked = await validateReferences(user.id, data, oldImages.map((i) => i.publicId));
  if ("error" in checked) return formError(checked.error ?? "Invalid listing.", values);

  // Decide the new status.
  const approval = checked.settings.listingApprovalRequired;
  const imagesChanged = JSON.stringify(oldImages.map((i) => i.publicId).sort()) !== JSON.stringify([...data.images].sort());
  const materialChange = imagesChanged || existing.title !== data.title || existing.description !== data.description;
  let status = existing.status;
  let publishedAt = existing.publishedAt;
  if (["draft", "rejected"].includes(existing.status)) {
    if (data.intent === "submit") {
      status = approval ? "pending" : "active";
      if (status === "active") publishedAt = new Date();
    }
  } else if (["active", "paused"].includes(existing.status) && materialChange && approval) {
    status = "pending"; // title, description or photos changed: re-check before it goes live again
  } else if (existing.status === "sold") {
    // Sold out, and the seller added more pieces: back on sale (re-checked first if the listing itself changed).
    status = materialChange && approval ? "pending" : "active";
    if (status === "active") publishedAt = new Date();
  }

  const oldById = new Map(oldImages.map((i) => [i.publicId, i]));
  await db.transaction(async (tx) => {
    await tx
      .update(products)
      .set({
        categoryId: data.categoryId,
        locationId: data.locationId,
        title: data.title,
        slug: slugify(data.title),
        description: data.description,
        price: data.price,
        quantity: data.quantity,
        condition: data.condition,
        isNegotiable: Boolean(data.isNegotiable),
        contactPreference: data.contactPreference,
        chowdeckDelivery: Boolean(data.chowdeckDelivery),
        status,
        publishedAt,
        soldAt: status === "sold" ? existing.soldAt : null,
        rejectionReason: status === "pending" ? null : existing.rejectionReason,
      })
      .where(eq(products.id, id));
    await tx.delete(productImages).where(eq(productImages.productId, id));
    await tx.insert(productImages).values(
      checked.verified.map((img, position) => {
        const old = oldById.get(img.publicId);
        return {
          productId: id,
          publicId: img.publicId,
          url: old?.url ?? img.secureUrl,
          width: old?.width ?? (img.width || null),
          height: old?.height ?? (img.height || null),
          position,
        };
      })
    );
  });

  // Remove photos the seller deleted.
  for (const old of oldImages) {
    if (!data.images.includes(old.publicId)) await deleteAsset("listing", old.publicId);
  }

  if (status === "pending" && existing.status !== "pending") pushAdminsLater({ title: "Edited listing waiting for approval", body: `${user.name}: ${data.title}`, link: "/admin/listings", tag: "admin-listings" });
  updateTag("listings");
  revalidatePath("/dashboard/listings");
  redirect(`/dashboard/listings?updated=${status}`);
}

/** Pause, resume or mark as sold. */
export async function setListingStatusAction(id: string, action: "pause" | "resume" | "sold"): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };

  const allowed: Record<typeof action, { from: string[]; to: "paused" | "active" | "sold" }> = {
    pause: { from: ["active"], to: "paused" },
    resume: { from: ["paused"], to: "active" },
    sold: { from: ["active", "paused"], to: "sold" },
  };
  const rule = allowed[action];
  if (!rule) return { ok: false, error: "Unknown action." };

  const updated = await db
    .update(products)
    .set({ status: rule.to, soldAt: rule.to === "sold" ? new Date() : undefined })
    .where(
      and(
        eq(products.id, id),
        eq(products.sellerId, guard.user.id),
        isNull(products.deletedAt),
        sql`${products.status} IN (${sql.join(rule.from.map((s) => sql`${s}`), sql`, `)})`
      )
    )
    .returning({ id: products.id });
  if (updated.length === 0) return { ok: false, error: "That change isn't possible for this listing right now." };

  updateTag("listings");
  revalidatePath("/dashboard/listings");
  const messages = { pause: "Listing paused — it's hidden until you resume it.", resume: "Listing is live again.", sold: "Marked as sold. Congratulations!" };
  return { ok: true, message: messages[action] };
}

export async function deleteListingAction(id: string): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const updated = await db
    .update(products)
    .set({ deletedAt: new Date() })
    .where(and(eq(products.id, id), eq(products.sellerId, guard.user.id), isNull(products.deletedAt)))
    .returning({ id: products.id });
  if (updated.length === 0) return { ok: false, error: "Listing not found." };
  updateTag("listings");
  revalidatePath("/dashboard/listings");
  return { ok: true, message: "Listing deleted." };
}

/** Count a view (called once per browser session per listing; sellers viewing their own don't count). */
export async function recordViewAction(id: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const guard = await guardAction("user");
  const viewerId = guard.ok ? guard.user.id : null;
  await db
    .update(products)
    .set({ viewCount: sql`${products.viewCount} + 1` })
    .where(and(eq(products.id, id), eq(products.status, "active"), viewerId ? sql`${products.sellerId} <> ${viewerId}` : undefined));
}

/* ------------------------------------------------------------------ */
/* Favourites                                                          */
/* ------------------------------------------------------------------ */

export type FavouriteResult = { ok: true; favourited: boolean } | { ok: false; error: string; needsLogin?: boolean };

export async function toggleFavouriteAction(productId: string): Promise<FavouriteResult> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: "Log in to save items.", needsLogin: true };
  if (!guard.user.emailVerified) return { ok: false, error: "Confirm your email to save items." };

  const [product] = await db
    .select({ sellerId: products.sellerId, price: products.price })
    .from(products)
    .where(and(eq(products.id, productId), isNull(products.deletedAt)));
  if (!product) return { ok: false, error: "Listing not found." };
  if (product.sellerId === guard.user.id) return { ok: false, error: "You can't save your own listing." };

  const removed = await db
    .delete(favourites)
    .where(and(eq(favourites.userId, guard.user.id), eq(favourites.productId, productId)))
    .returning({ productId: favourites.productId });
  if (removed.length > 0) {
    revalidatePath("/dashboard/favourites");
    return { ok: true, favourited: false };
  }

  if (!(await consumeRateLimit(`favourite:${guard.user.id}`, 200, 60 * 60))) {
    return { ok: false, error: "Slow down a little and try again." };
  }
  await db.insert(favourites).values({ userId: guard.user.id, productId, priceAtSave: product.price }).onConflictDoNothing();
  revalidatePath("/dashboard/favourites");
  return { ok: true, favourited: true };
}

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

export async function reportListingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardAction("user");
  if (!guard.ok) return formError("Log in to report a listing.");

  const parsed = reportSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error, formValues(formData));
  const data = parsed.data;

  const [product] = await db.select({ sellerId: products.sellerId }).from(products).where(eq(products.id, data.productId));
  if (!product) return formError("Listing not found.");
  if (product.sellerId === guard.user.id) return formError("You can't report your own listing.");

  if (!(await consumeRateLimit(`report:${guard.user.id}`, 10, 24 * 60 * 60))) {
    return formError("You've sent a lot of reports today. Our team is reviewing them.");
  }

  await db.insert(reports).values({
    reporterId: guard.user.id,
    productId: data.productId,
    reportedUserId: product.sellerId,
    reason: data.reason,
    details: data.details || null,
  });
  return formSuccess("Thanks for letting us know. Our team will review this listing.");
}
