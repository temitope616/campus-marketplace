/**
 * Transaction PIN: a 4-digit PIN asked for before paying from the wallet and before withdrawing.
 *
 * Security:
 * - Only a salted scrypt hash is stored (`scrypt$<salt>$<hash>`), never the PIN itself, so even
 *   someone with a copy of the database can't read anyone's PIN.
 * - 5 wrong attempts lock the PIN for 30 minutes (stops guessing all 10,000 combinations).
 * - Forgotten PINs are reset only through a one-time link sent to the account's email address.
 *   The link token is stored as a SHA-256 hash and expires after 30 minutes.
 */
import "server-only";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { transactionPins } from "@/db/schema";

const scrypt = promisify(scryptCb) as (pin: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export const PIN_PATTERN = /^\d{4}$/;
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 30;
export const RESET_LINK_MINUTES = 30;

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(pin, salt, 32);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

async function matches(pin: string, stored: string): Promise<boolean> {
  const [scheme, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scrypt(pin, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}

/** Rejects PINs that are trivial to guess. */
export function weakPinReason(pin: string): string | null {
  if (!PIN_PATTERN.test(pin)) return "Your PIN must be exactly 4 digits.";
  if (/^(\d)\1{3}$/.test(pin)) return "Don't use the same digit four times.";
  if ("0123456789".includes(pin) || "9876543210".includes(pin)) return "Don't use digits in a row like 1234.";
  return null;
}

export async function hasPin(userId: string): Promise<boolean> {
  const [row] = await db.select({ id: transactionPins.userId }).from(transactionPins).where(eq(transactionPins.userId, userId));
  return Boolean(row);
}

export async function savePin(userId: string, pin: string) {
  const pinHash = await hashPin(pin);
  await db
    .insert(transactionPins)
    .values({ userId, pinHash })
    .onConflictDoUpdate({
      target: transactionPins.userId,
      set: { pinHash, failedAttempts: 0, lockedUntil: null, resetCodeHash: null, resetExpiresAt: null, resetAttempts: 0, updatedAt: new Date() },
    });
}

export type PinCheck = { ok: true } | { ok: false; error: string; needsPin?: boolean };

/** Check a user's PIN before moving money. Counts wrong attempts and locks after too many. */
export async function checkPin(userId: string, pin: string | undefined | null): Promise<PinCheck> {
  const [row] = await db.select().from(transactionPins).where(eq(transactionPins.userId, userId));
  if (!row) return { ok: false, needsPin: true, error: "Create your transaction PIN first (Settings → Transaction PIN)." };
  if (row.lockedUntil && row.lockedUntil > new Date()) {
    const mins = Math.ceil((row.lockedUntil.getTime() - Date.now()) / 60_000);
    return { ok: false, error: `Too many wrong PINs. Try again in ${mins} minute${mins === 1 ? "" : "s"}, or reset your PIN from Settings.` };
  }
  if (!pin || !PIN_PATTERN.test(pin)) return { ok: false, error: "Enter your 4-digit transaction PIN." };

  if (await matches(pin, row.pinHash)) {
    if (row.failedAttempts > 0 || row.lockedUntil) {
      await db.update(transactionPins).set({ failedAttempts: 0, lockedUntil: null }).where(eq(transactionPins.userId, userId));
    }
    return { ok: true };
  }

  const attempts = row.failedAttempts + 1;
  const lock = attempts >= MAX_ATTEMPTS;
  await db
    .update(transactionPins)
    .set({ failedAttempts: lock ? 0 : sql`${transactionPins.failedAttempts} + 1`, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null })
    .where(eq(transactionPins.userId, userId));
  if (lock) return { ok: false, error: `Too many wrong PINs. Your PIN is locked for ${LOCK_MINUTES} minutes. You can reset it from Settings.` };
  const left = MAX_ATTEMPTS - attempts;
  return { ok: false, error: `Wrong PIN. ${left} attempt${left === 1 ? "" : "s"} left.` };
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Creates a one-time reset token (returned once, to be emailed) and stores only its hash. */
export async function createResetToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db
    .update(transactionPins)
    .set({ resetCodeHash: sha256(token), resetExpiresAt: new Date(Date.now() + RESET_LINK_MINUTES * 60_000), resetAttempts: 0 })
    .where(eq(transactionPins.userId, userId));
  return token;
}

/** True if the token is this user's current, unexpired reset token. */
export async function isValidResetToken(userId: string, token: string): Promise<boolean> {
  if (!token || token.length > 100) return false;
  const [row] = await db
    .select({ hash: transactionPins.resetCodeHash, expires: transactionPins.resetExpiresAt })
    .from(transactionPins)
    .where(eq(transactionPins.userId, userId));
  if (!row?.hash || !row.expires || row.expires < new Date()) return false;
  const a = Buffer.from(row.hash);
  const b = Buffer.from(sha256(token));
  return a.length === b.length && timingSafeEqual(a, b);
}
