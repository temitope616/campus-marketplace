"use server";

import { revalidatePath } from "next/cache";
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { profiles, studentVerifications, user as userTable } from "@/db/schema";
import { deleteAsset, imageUrl, verifyUploadedAsset } from "@/lib/cloudinary";
import { formError, formSuccess, formValues, fromZodError, type FormState } from "@/lib/form-state";
import { pushAdminsLater } from "@/lib/audit";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";
import { addressRule } from "@/features/auth/schemas";
import { profileSchema, verificationSchema } from "./schemas";

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardAction("user");
  if (!guard.ok) return formError(guard.error);

  const values = formValues(formData);
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error, values);
  const data = parsed.data;

  await db.transaction(async (tx) => {
    await tx.update(userTable).set({ name: data.name }).where(eq(userTable.id, guard.user.id));
    await tx
      .update(profiles)
      .set({
        phone: data.phone,
        department: data.department || null,
        studentStatus: data.studentStatus,
        whatsappEnabled: Boolean(data.whatsappEnabled),
      })
      .where(eq(profiles.userId, guard.user.id));
  });

  revalidatePath("/dashboard", "layout");
  return formSuccess("Profile saved.");
}

export type SimpleResult = { ok: true; message?: string } | { ok: false; error: string };

/** Called after the browser uploaded a new profile photo to Cloudinary. */
export async function saveAvatarAction(publicId: string): Promise<SimpleResult> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };

  const asset = await verifyUploadedAsset("avatar", guard.user.id, publicId);
  if (!asset) return { ok: false, error: "That image couldn't be used. Upload a JPG, PNG or WebP photo under 2 MB." };

  const url = imageUrl(asset.publicId, { width: 256, height: 256, crop: "fill" });
  await db.update(userTable).set({ image: url }).where(eq(userTable.id, guard.user.id));

  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Profile photo updated." };
}

export async function removeAvatarAction(): Promise<SimpleResult> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  await db.update(userTable).set({ image: null }).where(eq(userTable.id, guard.user.id));
  revalidatePath("/dashboard", "layout");
  return { ok: true, message: "Profile photo removed." };
}

export async function submitVerificationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardAction("user");
  if (!guard.ok) return formError(guard.error);
  const user = guard.user;

  const values = formValues(formData);
  if (!user.emailVerified) return formError("Confirm your email address first.", values);
  if (user.profile.verificationStatus === "verified") return formError("You're already verified.", values);
  if (user.profile.verificationStatus === "pending") {
    return formError("Your verification is already being reviewed. We'll notify you soon.", values);
  }

  const parsed = verificationSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error, values);
  const data = parsed.data;

  if (!(await consumeRateLimit(`verification:${user.id}`, 5, 24 * 60 * 60))) {
    return formError("Too many verification attempts today. Please try again tomorrow.", values);
  }

  // One matric number per account.
  const [taken] = await db
    .select({ userId: profiles.userId })
    .from(profiles)
    .where(and(eq(profiles.matricNumber, data.matricNumber), ne(profiles.userId, user.id)))
    .limit(1);
  const selfieId = data.documentType === "id_card" ? data.selfiePublicId : "";
  if (taken) {
    await deleteAsset("verification", data.documentPublicId);
    if (selfieId) await deleteAsset("verification", selfieId);
    return formError(
      "This matric number is already linked to another CampusCycle account. If it's yours, contact support.",
      values
    );
  }

  const asset = await verifyUploadedAsset("verification", user.id, data.documentPublicId);
  if (!asset) {
    return formError("We couldn't read that upload. Use a clear JPG, PNG or WebP photo under 5 MB.", values);
  }
  const selfie = selfieId ? await verifyUploadedAsset("verification", user.id, selfieId) : null;
  if (selfieId && !selfie) {
    return formError("We couldn't read your selfie. Please take it again.", values);
  }

  try {
    await db.transaction(async (tx) => {
      await tx.insert(studentVerifications).values({
        userId: user.id,
        matricNumber: data.matricNumber,
        documentType: data.documentType,
        documentPublicId: asset.publicId,
        selfiePublicId: selfie?.publicId ?? null,
      });
      await tx.update(profiles).set({ verificationStatus: "pending" }).where(eq(profiles.userId, user.id));
    });
  } catch (error) {
    // Unique index: only one pending request per student.
    console.error("Verification submit failed:", error);
    await deleteAsset("verification", asset.publicId);
    if (selfie) await deleteAsset("verification", selfie.publicId);
    return formError("You already have a verification request under review.", values);
  }

  pushAdminsLater({ title: "New student verification", body: `${guard.user.name} sent their ID card and live photo.`, link: "/admin/verifications", tag: "admin-verifications" });
  revalidatePath("/dashboard", "layout");
  return formSuccess("Thanks! Your documents are with our team. Most reviews are done within 24 hours.");
}

/** Delivery address (required at sign-up; users can change it any time). */
export async function updateAddressAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardAction("user");
  if (!guard.ok) return formError(guard.error);
  const values = formValues(formData);
  const parsed = addressRule.safeParse(formData.get("address"));
  if (!parsed.success) return formError(parsed.error.issues[0]?.message ?? "Enter a valid address.", values);
  const area = String(formData.get("area") ?? "").trim().slice(0, 150);
  if (area && area.length < 3) return formError('Enter a street or area name, e.g. "Iba Road, Ojo".', values);
  // A missing or empty field means "no GPS point" (Number(null) would be 0, a point in the sea).
  const rawLat = formData.get("lat");
  const rawLng = formData.get("lng");
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  const pinned = typeof rawLat === "string" && typeof rawLng === "string" && rawLat.trim() !== "" && rawLng.trim() !== "" && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  await db
    .update(profiles)
    .set({ address: parsed.data, deliveryArea: area || null, addressLat: pinned ? lat : null, addressLng: pinned ? lng : null })
    .where(eq(profiles.userId, guard.user.id));
  revalidatePath("/dashboard", "layout");
  return formSuccess("Address saved. Deliveries and pickups will use it.");
}

export async function updateNotificationPrefsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardAction("user");
  if (!guard.ok) return formError(guard.error);
  await db
    .update(profiles)
    .set({ emailNotifications: formData.get("emailNotifications") === "on" })
    .where(eq(profiles.userId, guard.user.id));
  revalidatePath("/dashboard/settings");
  return formSuccess("Notification preferences saved.");
}

export async function requestAccountDeletionAction(): Promise<SimpleResult> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  await db.update(profiles).set({ deletionRequestedAt: new Date() }).where(eq(profiles.userId, guard.user.id));
  revalidatePath("/dashboard/settings");
  return { ok: true, message: "Deletion requested. Our team will review it and contact you by email." };
}

export async function cancelAccountDeletionAction(): Promise<SimpleResult> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  await db.update(profiles).set({ deletionRequestedAt: null }).where(eq(profiles.userId, guard.user.id));
  revalidatePath("/dashboard/settings");
  return { ok: true, message: "Deletion request cancelled." };
}
