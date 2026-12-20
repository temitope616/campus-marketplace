import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { payments, withdrawals } from "@/db/schema";
import { notify } from "@/lib/audit";
import { depositWalletCredit } from "@/lib/fees";
import { formatKobo } from "@/lib/money";
import { initiateTransfer, isPaystackTestMode, TEST_RECIPIENT_PREFIX, verifyTransaction, PaystackError } from "@/lib/paystack";
import { moveMoney } from "./ledger";

/**
 * Credit a wallet deposit exactly once. Called by the webhook AND the callback
 * page (whichever arrives first); the row lock + fulfilledAt make it idempotent.
 * The amount is always re-checked against Paystack's own verification.
 */
export async function fulfilDeposit(reference: string): Promise<"credited" | "already" | "failed" | "pending" | "unknown"> {
  const [payment] = await db.select().from(payments).where(eq(payments.reference, reference));
  if (!payment || payment.purpose !== "wallet_deposit") return "unknown";
  if (payment.fulfilledAt) return "already";

  const verified = await verifyTransaction(reference);
  if (verified.status !== "success") {
    if (["failed", "abandoned", "reversed"].includes(verified.status)) {
      await db
        .update(payments)
        .set({ status: verified.status === "abandoned" ? "abandoned" : "failed", failureReason: verified.gateway_response, providerResponse: verified })
        .where(and(eq(payments.id, payment.id), sql`${payments.fulfilledAt} IS NULL`));
      return "failed";
    }
    return "pending";
  }
  // If the Paystack account passes fees to customers, `amount` includes the fee and `requested_amount` is ours.
  const requested = verified.requested_amount ?? verified.amount;
  if ((verified.amount !== payment.amountKobo && requested !== payment.amountKobo) || verified.currency !== "NGN") {
    console.error("Deposit amount mismatch", { reference, expected: payment.amountKobo, got: verified.amount });
    await db.update(payments).set({ status: "failed", failureReason: "Amount mismatch", providerResponse: verified }).where(eq(payments.id, payment.id));
    return "failed";
  }

  return db.transaction(async (tx) => {
    // Lock the payment row so two simultaneous confirmations can't both credit.
    const [locked] = await tx.execute<{ fulfilled_at: Date | null }>(sql`SELECT fulfilled_at FROM payments WHERE id = ${payment.id} FOR UPDATE`);
    if (locked?.fulfilled_at) return "already" as const;

    // Older deposits stored the credit up front; new ones get amount paid − Paystack's real fee.
    // Customer paid the fee on top (Paystack setting) → wallet gets the full amount. Otherwise amount − Paystack's real fee.
    const customerPaidFee = verified.amount > payment.amountKobo;
    const credit = payment.walletCreditKobo ?? (customerPaidFee ? payment.amountKobo : depositWalletCredit(verified.amount, verified.fees));
    await tx
      .update(payments)
      .set({ walletCreditKobo: credit, status: "success", paidAt: verified.paid_at ? new Date(verified.paid_at) : new Date(), fulfilledAt: new Date(), channel: verified.channel, paystackTransactionId: String(verified.id), providerResponse: verified })
      .where(eq(payments.id, payment.id));
    await moveMoney(tx, { userId: payment.userId, amountKobo: credit, type: "deposit", description: "Wallet top-up", paymentId: payment.id });
    await notify(tx, payment.userId, { type: "payment_success", title: `${formatKobo(credit)} added to your wallet`, body: customerPaidFee ? `You paid ${formatKobo(verified.amount)} including Paystack's fee.` : `You paid ${formatKobo(verified.amount)}. Only Paystack's processing fee was deducted.`, link: "/dashboard/wallet" });
    return "credited" as const;
  });
}

/** Send an approved withdrawal to the user's bank via a Paystack transfer. */
export async function sendWithdrawal(withdrawalId: string): Promise<{ ok: boolean; error?: string }> {
  const [w] = await db.select().from(withdrawals).where(eq(withdrawals.id, withdrawalId));
  if (!w || w.status !== "pending") return { ok: false, error: "Withdrawal is not pending." };

  const claimed = await db
    .update(withdrawals)
    .set({ status: "processing" })
    .where(and(eq(withdrawals.id, w.id), eq(withdrawals.status, "pending")))
    .returning({ id: withdrawals.id });
  if (claimed.length === 0) return { ok: false, error: "Already being processed." };

  // Test mode + simulated test bank account: no real transfer is possible, so complete it as a simulation.
  if (w.recipientCode.startsWith(TEST_RECIPIENT_PREFIX)) {
    if (!isPaystackTestMode()) {
      await settleWithdrawal(w.reference, "failed", "This is a test bank account. Add your real bank account.");
      return { ok: false, error: "This is a test bank account. Add your real bank account." };
    }
    await db.update(withdrawals).set({ transferCode: "TEST-SIMULATED" }).where(eq(withdrawals.id, w.id));
    await settleWithdrawal(w.reference, "success");
    return { ok: true };
  }

  try {
    const transfer = await initiateTransfer({ amountKobo: w.amountKobo - w.feeKobo, recipient: w.recipientCode, reference: w.reference, reason: "CampusCycle wallet withdrawal" });
    await db.update(withdrawals).set({ transferCode: transfer.transfer_code }).where(eq(withdrawals.id, w.id));
    if (transfer.status === "success") await settleWithdrawal(w.reference, "success");
    return { ok: true };
  } catch (error) {
    const reason = error instanceof PaystackError ? error.message : "Transfer could not be started";
    await settleWithdrawal(w.reference, "failed", reason);
    return { ok: false, error: reason };
  }
}

/** Final state of a withdrawal (from the transfer webhook or an immediate failure). Refunds on failure — once. */
export async function settleWithdrawal(reference: string, outcome: "success" | "failed", reason?: string) {
  await db.transaction(async (tx) => {
    const [w] = await tx.execute<{ id: string; user_id: string; amount_kobo: number; status: string }>(
      sql`SELECT id, user_id, amount_kobo, status FROM withdrawals WHERE reference = ${reference} FOR UPDATE`
    );
    if (!w || w.status === "success" || w.status === "failed" || w.status === "rejected") return;

    await tx.update(withdrawals).set({ status: outcome, failureReason: reason ?? null }).where(eq(withdrawals.id, w.id));
    if (outcome === "failed") {
      await moveMoney(tx, { userId: w.user_id, amountKobo: w.amount_kobo, type: "withdrawal_reversal", description: "Withdrawal failed — money returned", withdrawalId: w.id });
      await notify(tx, w.user_id, { type: "payment_failed", title: "Withdrawal failed", body: `${formatKobo(w.amount_kobo)} is back in your wallet. ${reason ?? ""}`.trim(), link: "/dashboard/wallet" });
    } else {
      await notify(tx, w.user_id, { type: "payment_success", title: `${formatKobo(w.amount_kobo)} sent to your bank`, link: "/dashboard/wallet" });
    }
  });
}

/**
 * Safety net for top-ups: if the Paystack webhook or the redirect back was missed, ask Paystack
 * about this user's recent pending deposits and credit any that succeeded. Called when the wallet
 * page opens. Safe to repeat: fulfilDeposit credits each payment once.
 */
export async function reconcilePendingDeposits(userId: string): Promise<number> {
  const pending = await db
    .select({ reference: payments.reference })
    .from(payments)
    .where(
      and(
        eq(payments.userId, userId),
        eq(payments.purpose, "wallet_deposit"),
        eq(payments.status, "pending"),
        sql`${payments.createdAt} > now() - interval '7 days'`
      )
    )
    .limit(5);
  let credited = 0;
  for (const p of pending) {
    try {
      if ((await fulfilDeposit(p.reference)) === "credited") credited++;
    } catch (error) {
      console.error("reconcile deposit", p.reference, error);
    }
  }
  return credited;
}
