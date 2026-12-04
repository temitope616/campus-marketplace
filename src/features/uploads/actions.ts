"use server";

import { createSignedUpload, isCloudinaryConfigured, type SignedUpload, type UploadKind } from "@/lib/cloudinary";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";

export type SignUploadResult = { ok: true; upload: SignedUpload } | { ok: false; error: string };

const KINDS: UploadKind[] = ["avatar", "verification", "listing"];

/** Gives the signed-in user permission to upload ONE file of the given kind. */
export async function signUploadAction(kind: UploadKind): Promise<SignUploadResult> {
  if (!KINDS.includes(kind)) return { ok: false, error: "Unknown upload type." };
  if (!isCloudinaryConfigured()) {
    return { ok: false, error: "Image uploads aren't set up yet (Cloudinary keys missing in .env.local)." };
  }

  const guard = await guardAction(kind === "listing" ? "verified-student" : "user");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (kind !== "avatar" && !guard.user.emailVerified) {
    return { ok: false, error: "Confirm your email address first." };
  }

  if (!(await consumeRateLimit(`upload:${guard.user.id}`, 40, 60 * 60))) {
    return { ok: false, error: "Too many uploads. Please try again later." };
  }

  return { ok: true, upload: createSignedUpload(kind, guard.user.id) };
}
