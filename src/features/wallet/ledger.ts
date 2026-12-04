/**
 * The wallet ledger. ALL balance changes go through moveMoney(), inside a
 * database transaction, which:
 *   1. updates the balance atomically (no read-then-write race conditions), and
 *   2. writes a wallet_entries row recording why and the balance afterwards.
 * The wallets_non_negative CHECK makes overspending impossible at the database level.
 */
import "server-only";
import { eq, sql } from "drizzle-orm";
import { wallets, walletEntries } from "@/db/schema";
import type { Tx } from "@/lib/audit";

type EntryType = (typeof walletEntries.$inferInsert)["type"];

export class InsufficientFundsError extends Error {
  constructor() {
    super("Insufficient wallet balance");
  }
}

export async function moveMoney(
  tx: Tx,
  input: {
    userId: string;
    amountKobo: number; // + credit, − debit
    type: EntryType;
    description: string;
    transactionId?: string;
    paymentId?: string;
    withdrawalId?: string;
  }
): Promise<number> {
  if (!Number.isInteger(input.amountKobo) || input.amountKobo === 0) throw new Error("Invalid amount");

  await tx.insert(wallets).values({ userId: input.userId }).onConflictDoNothing();

  let balance: number;
  try {
    const [row] = await tx
      .update(wallets)
      .set({ balanceKobo: sql`${wallets.balanceKobo} + ${input.amountKobo}` })
      .where(eq(wallets.userId, input.userId))
      .returning({ balance: wallets.balanceKobo });
    balance = row.balance;
  } catch (error) {
    if (String((error as { cause?: { message?: string } })?.cause?.message ?? error).includes("wallets_non_negative")) {
      throw new InsufficientFundsError();
    }
    throw error;
  }

  await tx.insert(walletEntries).values({
    userId: input.userId,
    type: input.type,
    amountKobo: input.amountKobo,
    balanceAfterKobo: balance,
    description: input.description,
    transactionId: input.transactionId ?? null,
    paymentId: input.paymentId ?? null,
    withdrawalId: input.withdrawalId ?? null,
  });
  return balance;
}
