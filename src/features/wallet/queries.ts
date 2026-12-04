import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { profiles, transactions, walletEntries, wallets, withdrawals } from "@/db/schema";

export async function getWalletOverview(userId: string) {
  const [[wallet], [held], entries, recentWithdrawals, [payout]] = await Promise.all([
    db.select({ balance: wallets.balanceKobo }).from(wallets).where(eq(wallets.userId, userId)),
    db
      .select({
        asBuyer: sql<number>`COALESCE(SUM(${transactions.amountKobo}) FILTER (WHERE ${transactions.buyerId} = ${userId}), 0)::int`,
        asSeller: sql<number>`COALESCE(SUM(${transactions.sellerPayoutKobo}) FILTER (WHERE ${transactions.sellerId} = ${userId}), 0)::int`,
      })
      .from(transactions)
      .where(inArray(transactions.status, ["paid", "disputed"])),
    db.select().from(walletEntries).where(eq(walletEntries.userId, userId)).orderBy(desc(walletEntries.createdAt)).limit(50),
    db.select().from(withdrawals).where(eq(withdrawals.userId, userId)).orderBy(desc(withdrawals.createdAt)).limit(10),
    db
      .select({ bankName: profiles.payoutBankName, accountNumber: profiles.payoutAccountNumber, accountName: profiles.payoutAccountName })
      .from(profiles)
      .where(and(eq(profiles.userId, userId))),
  ]);
  return {
    balanceKobo: wallet?.balance ?? 0,
    inEscrowKobo: held?.asBuyer ?? 0,
    incomingKobo: held?.asSeller ?? 0,
    entries,
    withdrawals: recentWithdrawals,
    payout: payout?.accountNumber ? payout : null,
  };
}
