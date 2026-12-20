/**
 * Paystack REST API client (server only). Amounts are in kobo.
 * Docs: https://paystack.com/docs/api/
 * The secret key never leaves the server.
 */
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const BASE = "https://api.paystack.co";

export function isPaystackConfigured(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY);
}

/** True while the site runs on Paystack TEST keys (sk_test_…): no real money moves. */
export function isPaystackTestMode(): boolean {
  return (process.env.PAYSTACK_SECRET_KEY ?? "").startsWith("sk_test_");
}

/**
 * Paystack test mode only allows 3 real bank-account lookups a day and won't create transfer
 * recipients for real accounts. Its test bank (code 001) resolves any 10-digit number, so it's
 * offered in test mode, and withdrawals to it are completed as simulated transfers.
 */
export const TEST_BANK: Bank = { name: "Paystack Test Bank (test mode only)", code: "001", slug: "paystack-test-bank" };
export const TEST_RECIPIENT_PREFIX = "TEST_RCP_";

type PaystackResponse<T> = { status: boolean; message: string; data: T };

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("Paystack is not configured (PAYSTACK_SECRET_KEY missing).");
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...init.headers },
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as PaystackResponse<T> | null;
  if (!res.ok || !json?.status) {
    throw new PaystackError(json?.message || `Paystack request failed (${res.status})`);
  }
  return json.data;
}

export class PaystackError extends Error {}

export async function initializeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}): Promise<{ authorization_url: string; reference: string }> {
  return call("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: "NGN",
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
    }),
  });
}

export type VerifiedTransaction = {
  id: number;
  status: "success" | "failed" | "abandoned" | "ongoing" | "pending" | "reversed";
  reference: string;
  amount: number;
  currency: string;
  channel: string;
  paid_at: string | null;
  gateway_response: string;
  /** Fee Paystack actually charged on this transaction, in kobo. */
  fees?: number | null;
  /** The amount we asked for. Differs from `amount` when the Paystack account makes customers pay the fee on top. */
  requested_amount?: number | null;
};

export async function verifyTransaction(reference: string): Promise<VerifiedTransaction> {
  return call(`/transaction/verify/${encodeURIComponent(reference)}`);
}

export type Bank = { name: string; code: string; slug: string };

export async function listBanks(): Promise<Bank[]> {
  const banks = await call<(Bank & { active: boolean; is_deleted: boolean })[]>("/bank?country=nigeria&currency=NGN&perPage=200");
  return banks.filter((b) => b.active && !b.is_deleted).map(({ name, code, slug }) => ({ name, code, slug }));
}

export async function resolveAccount(accountNumber: string, bankCode: string): Promise<{ account_name: string; account_number: string }> {
  return call(`/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`);
}

export async function createTransferRecipient(input: { name: string; accountNumber: string; bankCode: string }): Promise<{ recipient_code: string }> {
  return call("/transferrecipient", {
    method: "POST",
    body: JSON.stringify({ type: "nuban", name: input.name, account_number: input.accountNumber, bank_code: input.bankCode, currency: "NGN" }),
  });
}

export async function initiateTransfer(input: { amountKobo: number; recipient: string; reference: string; reason: string }): Promise<{ transfer_code: string; status: string }> {
  return call("/transfer", {
    method: "POST",
    body: JSON.stringify({ source: "balance", amount: input.amountKobo, recipient: input.recipient, reference: input.reference, reason: input.reason }),
  });
}

/** Paystack signs webhooks with HMAC-SHA512 of the raw body using your secret key. */
export function isValidWebhookSignature(rawBody: string, signature: string | null): boolean {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key || !signature) return false;
  const expected = createHmac("sha512", key).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Unique, unguessable payment reference, e.g. CC-DEP-lq2x8f-9a1b2c3d. */
export function newReference(prefix: string): string {
  return `CC-${prefix}-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`;
}
