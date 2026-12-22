/**
 * Funding CampusCycle's Chowdeck Relay wallet. Chowdeck takes the rider fee from that wallet at
 * the moment a rider is booked, and the only way to fund it is a bank transfer to its virtual
 * account. So when the balance (read from Chowdeck's API) is below the admin's threshold, we send
 * the admin's top-up amount there with a Paystack transfer from CampusCycle's Paystack balance,
 * where the buyers' delivery payments already sit.
 *
 * Only one top-up can be in flight at a time: a transfer takes a while to show up in Chowdeck's
 * balance, and without this guard every check in between would send another one.
 */
import "server-only";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { chowdeckTopUps, platformSettings } from "@/db/schema";
import { pushAdminsLater } from "@/lib/audit";
import { getVirtualAccount, getWalletBalance, isChowdeckConfigured } from "@/lib/chowdeck";
import { formatKobo } from "@/lib/money";
import { createTransferRecipient, initiateTransfer, isPaystackConfigured, isPaystackTestMode, listBanks, newReference, PaystackError } from "@/lib/paystack";
import { readSettings } from "@/features/settings/queries";

/** References of our top-up transfers start with this, so the Paystack webhook can tell them from withdrawals. */
export const TOP_UP_PREFIX = "CC-CDK-";
/** A top-up still "pending" after this long no longer blocks a new one. */
const IN_FLIGHT_HOURS = 6;

export type TopUpResult = { status: "disabled" | "not_configured" | "enough" | "in_flight" | "sent" | "skipped" | "failed"; message: string; balanceKobo?: number };

/** Paystack's bank code for the Chowdeck virtual account's bank (Chowdeck returns a NIP code, Paystack wants its own). */
async function paystackBankCode(bankName: string, chowdeckCode: string): Promise<string> {
  const banks = await listBanks();
  const words = bankName.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3 && w !== "bank");
  const match = banks.find((b) => b.code === chowdeckCode) ?? banks.find((b) => words.length > 0 && words.every((w) => b.name.toLowerCase().includes(w)));
  if (!match) throw new PaystackError(`Paystack has no bank matching "${bankName}"`);
  return match.code;
}

async function recipientCode(): Promise<string> {
  const [row] = await db.select({ code: platformSettings.chowdeckRecipientCode }).from(platformSettings).where(eq(platformSettings.id, 1));
  if (row?.code) return row.code;
  const account = await getVirtualAccount();
  const bankCode = await paystackBankCode(account.bank_name, account.bank_code);
  const { recipient_code } = await createTransferRecipient({ name: account.account_name, accountNumber: account.account_number, bankCode });
  await db.update(platformSettings).set({ chowdeckRecipientCode: recipient_code }).where(eq(platformSettings.id, 1));
  return recipient_code;
}

/**
 * Top up the Chowdeck wallet if it's below the admin's threshold.
 * @param force admin pressed "Top up now": skip the threshold check (still one at a time).
 */
export async function topUpIfLow(trigger: string, force = false): Promise<TopUpResult> {
  const settings = await readSettings();
  if (!settings.chowdeckAutoTopUp && !force) return { status: "disabled", message: "Automatic top-ups are turned off." };
  if (!isChowdeckConfigured()) return { status: "not_configured", message: "Chowdeck isn't configured." };

  const balance = await getWalletBalance();
  if (!force && balance >= settings.chowdeckTopUpThresholdKobo) return { status: "enough", message: `Balance ${formatKobo(balance)} is above the threshold.`, balanceKobo: balance };
  const amount = settings.chowdeckTopUpAmountKobo;

  // Claim the single top-up slot atomically (advisory lock + check + insert in one transaction).
  const claim = await db.transaction(async (tx) => {
    const [lock] = await tx.execute<{ ok: boolean }>(sql`SELECT pg_try_advisory_xact_lock(hashtext('chowdeck_top_up')) AS ok`);
    if (!lock?.ok) return null;
    const since = new Date(Date.now() - IN_FLIGHT_HOURS * 3_600_000);
    const [recent] = await tx
      .select({ id: chowdeckTopUps.id, status: chowdeckTopUps.status })
      .from(chowdeckTopUps)
      .where(and(inArray(chowdeckTopUps.status, ["pending", "skipped"]), gte(chowdeckTopUps.createdAt, since)))
      .orderBy(desc(chowdeckTopUps.createdAt))
      .limit(1);
    if (recent && !(force && recent.status === "skipped")) return { blocked: recent.status } as const;
    const testMode = !isPaystackConfigured() || isPaystackTestMode();
    const [row] = await tx
      .insert(chowdeckTopUps)
      .values({
        amountKobo: amount,
        balanceBeforeKobo: balance,
        reference: newReference("CDK"),
        status: testMode ? "skipped" : "pending",
        reason: testMode ? `Paystack test mode can't send money to real accounts. (${trigger})` : trigger,
      })
      .returning();
    return { row, testMode } as const;
  });
  if (!claim) return { status: "in_flight", message: "Another top-up check is running." };
  if ("blocked" in claim) return { status: "in_flight", message: claim.blocked === "pending" ? "A top-up is already on its way." : "Already flagged for a manual top-up.", balanceKobo: balance };

  const { row, testMode } = claim;
  if (testMode) {
    const account = await getVirtualAccount().catch(() => null);
    pushAdminsLater({
      title: `Chowdeck wallet low: ${formatKobo(balance)}`,
      body: `Test mode can't transfer automatically. Send ${formatKobo(amount)} to ${account ? `${account.account_number} (${account.bank_name})` : "the Chowdeck virtual account"}.`,
      link: "/admin/deliveries",
    });
    return { status: "skipped", message: "Paystack is in test mode, so no transfer was sent. Admins were asked to top up by hand.", balanceKobo: balance };
  }

  try {
    const transfer = await initiateTransfer({ amountKobo: amount, recipient: await recipientCode(), reference: row.reference, reason: "CampusCycle Chowdeck wallet top-up" });
    await db.update(chowdeckTopUps).set({ transferCode: transfer.transfer_code }).where(eq(chowdeckTopUps.id, row.id));
    pushAdminsLater({ title: `Chowdeck wallet top-up of ${formatKobo(amount)} sent`, body: `Balance was ${formatKobo(balance)}.`, link: "/admin/deliveries" });
    return { status: "sent", message: `Sent ${formatKobo(amount)} to the Chowdeck wallet.`, balanceKobo: balance };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Transfer failed";
    await db.update(chowdeckTopUps).set({ status: "failed", reason: `${reason} (${trigger})` }).where(eq(chowdeckTopUps.id, row.id));
    pushAdminsLater({ title: "Chowdeck wallet top-up failed", body: `${reason}. Balance is ${formatKobo(balance)}. Top up by hand.`, link: "/admin/deliveries" });
    return { status: "failed", message: reason, balanceKobo: balance };
  }
}

/** Paystack webhook: a top-up transfer finished. */
export async function settleTopUp(reference: string, outcome: "success" | "failed", reason?: string) {
  const [row] = await db
    .update(chowdeckTopUps)
    .set({ status: outcome, ...(reason ? { reason } : {}) })
    .where(and(eq(chowdeckTopUps.reference, reference), eq(chowdeckTopUps.status, "pending")))
    .returning();
  if (row && outcome === "failed") pushAdminsLater({ title: "Chowdeck wallet top-up failed", body: `${formatKobo(row.amountKobo)}: ${reason ?? "transfer failed"}. Top up by hand.`, link: "/admin/deliveries" });
}
