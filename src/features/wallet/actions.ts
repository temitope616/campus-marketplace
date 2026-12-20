"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { payments, profiles, wallets, withdrawals } from "@/db/schema";
import { notify, writeAudit } from "@/lib/audit";
import { getSiteUrl } from "@/lib/env";
import { withdrawalTransferFee } from "@/lib/fees";
import { formatKobo } from "@/lib/money";
import {
  createTransferRecipient,
  initializeTransaction,
  isPaystackConfigured,
  isPaystackTestMode,
  listBanks,
  newReference,
  PaystackError,
  resolveAccount,
  TEST_BANK,
  TEST_RECIPIENT_PREFIX,
  type Bank,
} from "@/lib/paystack";
import { checkPin } from "@/lib/pin";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";
import { readSettings } from "@/features/settings/queries";
import { InsufficientFundsError, moveMoney } from "./ledger";
import { fulfilDeposit, sendWithdrawal } from "./service";

type Fail = { ok: false; error: string };

/** The origin of the current request (https://campus-marketplace-livid.vercel.app), else the configured site URL. */
async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return getSiteUrl();
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
const NOT_CONFIGURED = "Payments aren't set up yet (Paystack keys missing).";

export async function startDepositAction(amountNaira: number): Promise<{ ok: true; url: string } | Fail> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!guard.user.emailVerified) return { ok: false, error: "Confirm your email first." };
  if (!isPaystackConfigured()) return { ok: false, error: NOT_CONFIGURED };

  const amount = z.number().int().min(100, "Minimum top-up is ₦100").max(1_000_000, "Maximum top-up is ₦1,000,000").safeParse(amountNaira);
  if (!amount.success) return { ok: false, error: amount.error.issues[0].message };
  if (!(await consumeRateLimit(`deposit:${guard.user.id}`, 10, 60 * 60))) return { ok: false, error: "Too many attempts. Try again later." };

  // The customer pays exactly what they typed. Paystack's actual fee is deducted when the wallet is credited.
  const chargeKobo = amount.data * 100;
  const reference = newReference("DEP");

  await db.insert(payments).values({
    userId: guard.user.id,
    purpose: "wallet_deposit",
    reference,
    amountKobo: chargeKobo,
    walletCreditKobo: null, // set when Paystack confirms (amount − Paystack's real fee)
    status: "pending",
  });

  try {
    const init = await initializeTransaction({
      email: guard.user.email,
      amountKobo: chargeKobo,
      reference,
      // Send the payer back to the site they actually paid from (works even if the site-URL env var is missing).
      callbackUrl: `${await requestOrigin()}/dashboard/wallet?reference=${reference}`,
      metadata: { purpose: "wallet_deposit", userId: guard.user.id },
    });
    return { ok: true, url: init.authorization_url };
  } catch (error) {
    await db.update(payments).set({ status: "failed", failureReason: String((error as Error).message) }).where(eq(payments.reference, reference));
    return { ok: false, error: error instanceof PaystackError ? error.message : "Couldn't start the payment. Try again." };
  }
}

/** Called when Paystack redirects back. Safe to call repeatedly. */
export async function confirmDepositAction(reference: string): Promise<{ ok: true; status: string } | Fail> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const [payment] = await db.select({ userId: payments.userId }).from(payments).where(eq(payments.reference, reference));
  if (!payment || payment.userId !== guard.user.id) return { ok: false, error: "Payment not found." };
  try {
    const status = await fulfilDeposit(reference);
    revalidatePath("/dashboard/wallet");
    return { ok: true, status };
  } catch (error) {
    console.error("confirmDeposit", error);
    return { ok: false, error: "We couldn't confirm this payment yet. If you were charged, it will appear shortly." };
  }
}

let bankCache: { at: number; banks: Bank[] } | null = null;

export async function getBanksAction(): Promise<{ ok: true; banks: Bank[] } | Fail> {
  if (!isPaystackConfigured()) return { ok: false, error: NOT_CONFIGURED };
  const withTest = (banks: Bank[]) => (isPaystackTestMode() ? [TEST_BANK, ...banks] : banks);
  if (bankCache && Date.now() - bankCache.at < 6 * 3600_000) return { ok: true, banks: withTest(bankCache.banks) };
  try {
    const banks = await listBanks();
    bankCache = { at: Date.now(), banks };
    return { ok: true, banks: withTest(banks) };
  } catch {
    return { ok: false, error: "Couldn't load banks. Try again." };
  }
}

export async function lookupAccountAction(accountNumber: string, bankCode: string): Promise<{ ok: true; accountName: string } | Fail> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!/^\d{10}$/.test(accountNumber)) return { ok: false, error: "Account number must be 10 digits." };
  if (!(await consumeRateLimit(`resolve:${guard.user.id}`, 20, 60 * 60))) return { ok: false, error: "Too many lookups. Try again later." };
  try {
    const res = await resolveAccount(accountNumber, bankCode);
    return { ok: true, accountName: res.account_name };
  } catch (error) {
    if (error instanceof PaystackError && /limit/i.test(error.message)) {
      return { ok: false, error: `Paystack test mode allows only 3 real bank lookups a day. Choose "${TEST_BANK.name}" and any 10-digit number to test withdrawals.` };
    }
    return { ok: false, error: "We couldn't find that account. Check the number and bank." };
  }
}

export async function saveBankAccountAction(input: { accountNumber: string; bankCode: string; bankName: string }): Promise<{ ok: true; message: string } | Fail> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!isPaystackConfigured()) return { ok: false, error: NOT_CONFIGURED };
  if (!/^\d{10}$/.test(input.accountNumber)) return { ok: false, error: "Account number must be 10 digits." };
  try {
    const resolved = await resolveAccount(input.accountNumber, input.bankCode);
    let recipientCode: string;
    try {
      recipientCode = (await createTransferRecipient({ name: resolved.account_name, accountNumber: input.accountNumber, bankCode: input.bankCode })).recipient_code;
    } catch (error) {
      // Paystack test mode refuses to create recipients for most accounts. Use a simulated one so withdrawals can be tested.
      if (!isPaystackTestMode()) throw error;
      recipientCode = `${TEST_RECIPIENT_PREFIX}${input.accountNumber}`;
    }
    await db
      .update(profiles)
      .set({
        payoutBankCode: input.bankCode,
        payoutBankName: input.bankName.slice(0, 100),
        payoutAccountNumber: input.accountNumber,
        payoutAccountName: resolved.account_name,
        payoutRecipientCode: recipientCode,
      })
      .where(eq(profiles.userId, guard.user.id));
    revalidatePath("/dashboard/wallet");
    return { ok: true, message: `Saved: ${resolved.account_name}` };
  } catch (error) {
    if (error instanceof PaystackError && /limit/i.test(error.message)) {
      return { ok: false, error: `Paystack test mode allows only 3 real bank lookups a day. Choose "${TEST_BANK.name}" to test withdrawals.` };
    }
    return { ok: false, error: error instanceof PaystackError ? error.message : "Couldn't save the bank account." };
  }
}

export async function requestWithdrawalAction(amountNaira: number, pin: string): Promise<{ ok: true; message: string } | Fail> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!isPaystackConfigured()) return { ok: false, error: NOT_CONFIGURED };
  const me = guard.user;

  const settings = await readSettings();
  const amountKobo = Math.round(amountNaira) * 100;
  if (!Number.isFinite(amountKobo) || amountKobo < settings.minWithdrawalKobo) {
    return { ok: false, error: `Minimum withdrawal is ${formatKobo(settings.minWithdrawalKobo)}.` };
  }
  const [profile] = await db
    .select({ code: profiles.payoutRecipientCode, bank: profiles.payoutBankName, number: profiles.payoutAccountNumber, name: profiles.payoutAccountName })
    .from(profiles)
    .where(eq(profiles.userId, me.id));
  if (!profile?.code || !profile.number || !profile.name || !profile.bank) return { ok: false, error: "Add your bank account first." };
  const [w] = await db.select({ b: wallets.balanceKobo }).from(wallets).where(eq(wallets.userId, me.id));
  if ((w?.b ?? 0) < amountKobo) return { ok: false, error: "You don't have that much in your wallet." };
  // Transaction PIN must be correct before any money leaves the wallet.
  const pinCheck = await checkPin(me.id, pin);
  if (!pinCheck.ok) return { ok: false, error: pinCheck.error };
  if (!(await consumeRateLimit(`withdraw:${me.id}`, 5, 24 * 3600))) return { ok: false, error: "Too many withdrawals today." };

  let withdrawalId: string;
  try {
    withdrawalId = await db.transaction(async (tx) => {
      const [w] = await tx
        .insert(withdrawals)
        .values({
          userId: me.id,
          amountKobo,
          feeKobo: withdrawalTransferFee(amountKobo),
          bankName: profile.bank!,
          accountNumber: profile.number!,
          accountName: profile.name!,
          recipientCode: profile.code!,
          reference: newReference("WDR"),
        })
        .returning({ id: withdrawals.id });
      await moveMoney(tx, { userId: me.id, amountKobo: -amountKobo, type: "withdrawal", description: `Withdrawal to ${profile.bank} ••${profile.number!.slice(-4)}`, withdrawalId: w.id });
      return w.id;
    });
  } catch (error) {
    if (error instanceof InsufficientFundsError) return { ok: false, error: "You don't have that much in your wallet." };
    throw error;
  }

  revalidatePath("/dashboard/wallet");
  if (settings.withdrawalsRequireApproval) {
    return { ok: true, message: "Withdrawal requested. It's sent to your bank after a quick security check (usually same day)." };
  }
  const sent = await sendWithdrawal(withdrawalId);
  return sent.ok ? { ok: true, message: "Withdrawal on its way to your bank." } : { ok: false, error: `Withdrawal failed and was refunded: ${sent.error}` };
}

/* Admin */

export async function reviewWithdrawalAction(id: string, decision: "approve" | "reject", note = ""): Promise<{ ok: true; message: string } | Fail> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  const [w] = await db.select().from(withdrawals).where(eq(withdrawals.id, id));
  if (!w || w.status !== "pending") return { ok: false, error: "This withdrawal isn't pending." };

  if (decision === "approve") {
    await db.transaction(async (tx) => {
      await tx.update(withdrawals).set({ reviewedBy: guard.user.id }).where(eq(withdrawals.id, id));
      await writeAudit(tx, guard.user, { action: "withdrawal.approve", targetTable: "withdrawals", targetId: id, after: { amountKobo: w.amountKobo } });
    });
    const sent = await sendWithdrawal(id);
    revalidatePath("/admin/withdrawals");
    return sent.ok ? { ok: true, message: "Transfer started." } : { ok: false, error: `Transfer failed (user refunded): ${sent.error}` };
  }

  if (note.trim().length < 5) return { ok: false, error: "Give a reason (at least 5 characters)." };
  await db.transaction(async (tx) => {
    await tx.update(withdrawals).set({ status: "rejected", failureReason: note, reviewedBy: guard.user.id }).where(eq(withdrawals.id, id));
    await moveMoney(tx, { userId: w.userId, amountKobo: w.amountKobo, type: "withdrawal_reversal", description: "Withdrawal rejected — money returned", withdrawalId: id });
    await notify(tx, w.userId, { type: "payment_failed", title: "Withdrawal not approved", body: note, link: "/dashboard/wallet" });
    await writeAudit(tx, guard.user, { action: "withdrawal.reject", targetTable: "withdrawals", targetId: id, reason: note });
  });
  revalidatePath("/admin/withdrawals");
  return { ok: true, message: "Rejected and refunded." };
}

export async function getWalletBalanceAction(): Promise<number | null> {
  const guard = await guardAction("user");
  if (!guard.ok) return null;
  const [w] = await db.select({ b: wallets.balanceKobo }).from(wallets).where(eq(wallets.userId, guard.user.id));
  return w?.b ?? 0;
}
