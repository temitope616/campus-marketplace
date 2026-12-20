"use server";

import { pushAdminsLater } from "@/lib/audit";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { auth } from "@/lib/auth";
import { deleteAsset, isCloudinaryConfigured, uploadPrivateImage } from "@/lib/cloudinary";
import { getSiteUrl } from "@/lib/env";
import { consumeRateLimit, getClientIp } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";
import {
  formError,
  formSuccess,
  formValues,
  fromZodError,
  type FormState,
} from "@/lib/form-state";
import { authErrorMessage, isEmailNotVerified } from "./errors";
import {
  changePasswordSchema,
  emailOnlySchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  safeNextPath,
  SELFIE_MAX_BYTES,
} from "./schemas";

const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const selfie = formData.get("selfie");
  formData.delete("selfie");
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error, values);
  const data = parsed.data;

  // Face photo for verification (required).
  if (!(selfie instanceof File) || selfie.size === 0) {
    return { ...formError("Take a clear photo of your face to continue.", values), fieldErrors: { selfie: ["Take a photo of your face"] } };
  }
  const bytes = Buffer.from(await selfie.arrayBuffer());
  const isImage =
    (bytes[0] === 0xff && bytes[1] === 0xd8) || // JPEG
    (bytes[0] === 0x89 && bytes[1] === 0x50) || // PNG
    bytes.subarray(8, 12).toString("ascii") === "WEBP";
  if (selfie.size > SELFIE_MAX_BYTES || !isImage) {
    return formError("That face photo couldn't be used. Please take it again.", values);
  }
  if (!isCloudinaryConfigured()) return formError("Photo uploads aren't set up yet. Please try again later.", values);

  const ip = await getClientIp();
  if (!(await consumeRateLimit(`register:${ip}`, 5, 60 * 60))) return formError(TOO_MANY, values);

  const selfiePublicId = await uploadPrivateImage(bytes, "signup");
  if (!selfiePublicId) return formError("We couldn't save your face photo. Check your connection and try again.", values);

  try {
    const result = await auth.api.signUpEmail({
      body: {
        name: data.name,
        email: data.email,
        password: data.password,
        callbackURL: "/dashboard?verified=1",
      },
      headers: await headers(),
    });

    // The profile row is created by the auth hook; fill in the extra registration details.
    await db
      .update(profiles)
      .set({
        studentStatus: data.studentStatus,
        department: data.department || null,
        phone: data.whatsapp,
        whatsappNumber: data.whatsapp,
        address: data.address,
        signupSelfiePublicId: selfiePublicId,
      })
      .where(eq(profiles.userId, result.user.id));
  } catch (error) {
    await deleteAsset("verification", selfiePublicId);
    return formError(authErrorMessage(error), values);
  }

  pushAdminsLater({ title: "New sign-up", body: `${data.name} just created an account.`, link: "/admin/signups", tag: "admin-signups" });
  redirect(`/verify-email?email=${encodeURIComponent(data.email)}`);
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error, values);
  const { email, password, next } = parsed.data;

  const ip = await getClientIp();
  if (!(await consumeRateLimit(`login:${ip}:${email}`, 8, 15 * 60))) return formError(TOO_MANY, values);

  try {
    await auth.api.signInEmail({
      body: { email, password, rememberMe: true, callbackURL: "/dashboard?verified=1" },
      headers: await headers(),
    });
  } catch (error) {
    if (isEmailNotVerified(error)) {
      // Better Auth has re-sent the link (sendOnSignIn). Show the "check your inbox" page.
      redirect(`/verify-email?email=${encodeURIComponent(email)}&resent=1`);
    }
    return formError(authErrorMessage(error), values);
  }

  redirect(safeNextPath(next));
}

export async function logoutAction(): Promise<void> {
  try {
    await auth.api.signOut({ headers: await headers() });
  } catch {
    // Already signed out — fine.
  }
  redirect("/");
}

export async function resendVerificationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = emailOnlySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error, formValues(formData));
  const { email } = parsed.data;

  const ip = await getClientIp();
  if (!(await consumeRateLimit(`resend:${ip}:${email}`, 3, 15 * 60))) return formError(TOO_MANY);

  try {
    await auth.api.sendVerificationEmail({ body: { email, callbackURL: "/dashboard?verified=1" } });
  } catch {
    // Don't reveal whether the email exists.
  }
  return formSuccess("If that email has an unconfirmed account, a new link is on its way. Check your spam folder too.");
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = emailOnlySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error, formValues(formData));
  const { email } = parsed.data;

  const ip = await getClientIp();
  if (!(await consumeRateLimit(`forgot:${ip}:${email}`, 3, 60 * 60))) return formError(TOO_MANY);

  try {
    await auth.api.requestPasswordReset({ body: { email, redirectTo: `${getSiteUrl()}/reset-password` } });
  } catch (error) {
    console.error("Password reset request failed:", error);
  }
  // Same answer whether or not the account exists (prevents email enumeration).
  return formSuccess("If an account exists for that email, we've sent a link to reset your password.");
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);

  try {
    await auth.api.resetPassword({ body: { token: parsed.data.token, newPassword: parsed.data.password } });
  } catch (error) {
    return formError(authErrorMessage(error));
  }
  redirect("/login?reset=1");
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardAction("user");
  if (!guard.ok) return formError(guard.error);

  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fromZodError(parsed.error);

  if (!(await consumeRateLimit(`change-password:${guard.user.id}`, 5, 15 * 60))) return formError(TOO_MANY);

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });
  } catch (error) {
    return formError(authErrorMessage(error));
  }
  return formSuccess("Password changed. You've been signed out on other devices.");
}
