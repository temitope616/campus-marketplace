"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { transactionPins } from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { resetPinEmail } from "@/lib/email-templates";
import { getSiteUrl } from "@/lib/env";
import { checkPin, createResetToken, hasPin, isValidResetToken, savePin, weakPinReason } from "@/lib/pin";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";

type Result = { ok: true; message: string } | { ok: false; error: string };

function validateNew(pin: string, confirm: string): string | null {
  const weak = weakPinReason(pin);
  if (weak) return weak;
  if (pin !== confirm) return "The two PINs don't match.";
  return null;
}

/** First-time PIN. Only allowed when the user has no PIN yet (changing needs the old PIN, resetting needs email). */
export async function createPinAction(pin: string, confirm: string): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (await hasPin(guard.user.id)) return { ok: false, error: "You already have a PIN. Change it in Settings, or reset it by email." };
  const bad = validateNew(pin, confirm);
  if (bad) return { ok: false, error: bad };
  await savePin(guard.user.id, pin);
  revalidatePath("/dashboard/settings");
  return { ok: true, message: "Transaction PIN created." };
}

export async function changePinAction(currentPin: string, pin: string, confirm: string): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const check = await checkPin(guard.user.id, currentPin);
  if (!check.ok) return { ok: false, error: check.error.replace("Wrong PIN", "Your current PIN is wrong") };
  const bad = validateNew(pin, confirm);
  if (bad) return { ok: false, error: bad };
  if (pin === currentPin) return { ok: false, error: "Choose a different PIN from your current one." };
  await savePin(guard.user.id, pin);
  return { ok: true, message: "PIN changed." };
}

/** Emails a one-time reset link. The reset itself only happens from that email link. */
export async function requestPinResetAction(): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const me = guard.user;
  if (!(await hasPin(me.id))) return { ok: false, error: "You haven't created a PIN yet." };
  if (!(await consumeRateLimit(`pin-reset:${me.id}`, 3, 60 * 60))) return { ok: false, error: "Too many reset emails. Try again in an hour." };

  const token = await createResetToken(me.id);
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const origin = host ? `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}` : getSiteUrl();
  const url = `${origin}/dashboard/settings/reset-pin?token=${encodeURIComponent(token)}`;
  try {
    await sendEmail({ to: me.email, ...resetPinEmail(me.name, url) });
  } catch (error) {
    console.error("pin reset email", error);
    return { ok: false, error: "We couldn't send the email. Try again shortly." };
  }
  const [user, domain] = me.email.split("@");
  return { ok: true, message: `Reset link sent to ${user.slice(0, 2)}•••@${domain}. Open it on this device within 30 minutes.` };
}

/** Sets a new PIN using the emailed link. The token must belong to the logged-in user and be unexpired. */
export async function resetPinWithLinkAction(token: string, pin: string, confirm: string): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!(await consumeRateLimit(`pin-reset-use:${guard.user.id}`, 10, 60 * 60))) return { ok: false, error: "Too many attempts. Try again later." };
  if (!(await isValidResetToken(guard.user.id, token))) return { ok: false, error: "This reset link is invalid or has expired. Request a new one from Settings." };
  const bad = validateNew(pin, confirm);
  if (bad) return { ok: false, error: bad };
  await savePin(guard.user.id, pin); // also clears the token, so the link works once
  await db.update(transactionPins).set({ resetCodeHash: null, resetExpiresAt: null }).where(eq(transactionPins.userId, guard.user.id));
  return { ok: true, message: "New PIN saved. You can pay and withdraw again." };
}
