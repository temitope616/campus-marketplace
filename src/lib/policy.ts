/**
 * The ONE place CampusCycle's public rules are written down.
 * Every page that mentions fees, payments or our relationship with LASU
 * must use these strings so the site never says two different things.
 */

/** Our relationship with the university — use this sentence everywhere. */
export const independenceStatement =
  "CampusCycle is an independent marketplace for LASU Ojo campus students. It is not run by, or affiliated with, Lagos State University.";

/** Short form for tight spaces (footer, auth panel). */
export const independenceShort = "Independent student marketplace · not affiliated with LASU";

export type FeeRule = { who: string; what: string; detail: string };

/**
 * Who pays what. Mirrors src/lib/fees.ts exactly:
 *   buyer pays  = item price (+ delivery, if chosen)
 *   seller gets = item price − CampusCycle commission (+ delivery cost to pay the rider)
 */
export const feeRules: FeeRule[] = [
  { who: "Everyone", what: "Listing is free", detail: "Creating an account, verifying and listing items costs nothing." },
  {
    who: "Buyer",
    what: "Pays the item price",
    detail: "No service fee is added for buyers. If you choose Chowdeck delivery, you also pay the delivery price shown at checkout (Chowdeck's live rider price plus a small CampusCycle delivery fee).",
  },
  {
    who: "Seller",
    what: "Pays CampusCycle's commission",
    detail: "A small commission is taken from the sale when the buyer confirms they received the item. You see the exact amount before you accept an order.",
  },
  {
    who: "Wallet top-up",
    what: "Paystack's processing fee",
    detail: "Only Paystack's own card/bank processing fee applies — CampusCycle adds nothing on top.",
  },
  {
    who: "Featured (optional)",
    what: "Seller pays for a boost",
    detail: "Sellers can choose to pay from their wallet to show a listing at the top for a few days. Nobody has to.",
  },
  { who: "Withdrawals", what: "Paystack's transfer fee", detail: "Only Paystack's bank transfer fee is deducted from the amount you withdraw — CampusCycle adds nothing." },
];

/** How paying works — the only two options, stated the same way everywhere. */
export const paymentRules = {
  secure:
    "Pay through CampusCycle: your money is held safely and only goes to the seller after you confirm you received the item.",
  inPerson:
    "Paying the seller directly (cash or transfer) is your choice, but CampusCycle can't protect or refund it — only pay after you've inspected the item.",
};
