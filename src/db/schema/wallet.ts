/**
 * Wallets, the money ledger, and withdrawals. Amounts in KOBO.
 *
 * Every change to a balance writes a wallet_entries row in the SAME database
 * transaction, so a wallet's balance can always be explained line by line.
 * The CHECK constraint makes a negative balance impossible.
 */
import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { payments, transactions } from "./payments";
import { walletEntryType, withdrawalStatus } from "./enums";

export const wallets = pgTable(
  "wallets",
  {
    userId: text()
      .primaryKey()
      .references(() => user.id, { onDelete: "restrict" }),
    balanceKobo: integer().notNull().default(0),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [check("wallets_non_negative", sql`${t.balanceKobo} >= 0`)]
);

export const withdrawals = pgTable(
  "withdrawals",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    amountKobo: integer().notNull(),
    /** Paystack transfer fee taken from the amount (the bank receives amountKobo - feeKobo). */
    feeKobo: integer().notNull().default(0),
    bankName: text().notNull(),
    accountNumber: text().notNull(),
    accountName: text().notNull(),
    recipientCode: text().notNull(),
    reference: text().notNull().unique(),
    transferCode: text(),
    status: withdrawalStatus().notNull().default("pending"),
    failureReason: text(),
    reviewedBy: text().references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [check("withdrawals_amount_positive", sql`${t.amountKobo} > 0`), index().on(t.status, t.createdAt), index().on(t.userId)]
);

export const walletEntries = pgTable(
  "wallet_entries",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    type: walletEntryType().notNull(),
    /** Positive = money in, negative = money out. */
    amountKobo: integer().notNull(),
    balanceAfterKobo: integer().notNull(),
    description: text().notNull(),
    transactionId: uuid().references(() => transactions.id, { onDelete: "set null" }),
    paymentId: uuid().references(() => payments.id, { onDelete: "set null" }),
    withdrawalId: uuid().references(() => withdrawals.id, { onDelete: "set null" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.userId, t.createdAt.desc())]
);

/**
 * Transaction PIN (4 digits) required to pay from the wallet and to withdraw.
 * Only a salted scrypt hash is stored, never the PIN. Kept apart from profiles so the
 * hash is never loaded with ordinary profile data. Reset codes are emailed and also hashed.
 */
export const transactionPins = pgTable("transaction_pins", {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  pinHash: text().notNull(),
  failedAttempts: integer().notNull().default(0),
  lockedUntil: timestamp({ withTimezone: true }),
  resetCodeHash: text(),
  resetExpiresAt: timestamp({ withTimezone: true }),
  resetAttempts: integer().notNull().default(0),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
