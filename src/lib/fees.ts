/**
 * How CampusCycle earns money on each escrow order. Pure functions (no I/O),
 * so they're easy to unit-test and to explain. All amounts in KOBO.
 *
 *   buyer pays   = item price + rider cost (live Chowdeck quote) + delivery earning
 *   seller gets  = item price − commission
 *   platform     = commission + delivery earning   (the rider cost pays Chowdeck)
 */
export type FeeSettings = {
  commissionType: "percent" | "fixed";
  commissionRate: number; // percent
  commissionFixedKobo: number;
  deliveryEarningType: "percent" | "fixed";
  deliveryEarningRate: number; // percent of the rider cost
  deliveryEarningFixedKobo: number;
};

export type OrderFees = {
  itemKobo: number;
  commissionKobo: number;
  /** Rider cost charged to the buyer (paid on to Chowdeck). */
  deliveryBaseKobo: number;
  deliveryEarningKobo: number;
  totalKobo: number;
  sellerPayoutKobo: number;
  platformEarningKobo: number;
};

function percentOf(amount: number, rate: number) {
  return Math.round((amount * rate) / 100);
}

/** CampusCycle's earning on a delivery whose rider costs `riderKobo` (0 = no delivery, no earning). */
export function deliveryEarning(riderKobo: number, s: Pick<FeeSettings, "deliveryEarningType" | "deliveryEarningRate" | "deliveryEarningFixedKobo">): number {
  if (riderKobo <= 0) return 0;
  return Math.max(0, s.deliveryEarningType === "percent" ? percentOf(riderKobo, s.deliveryEarningRate) : s.deliveryEarningFixedKobo);
}

/** @param riderKobo the Chowdeck quote for this order's delivery, or 0 for meetup / an item that shares another order's rider. */
export function computeOrderFees(itemKobo: number, riderKobo: number, s: FeeSettings): OrderFees {
  if (!Number.isInteger(itemKobo) || itemKobo <= 0) throw new Error("Item amount must be a positive whole number of kobo");
  if (!Number.isInteger(riderKobo) || riderKobo < 0) throw new Error("Delivery cost must be a whole number of kobo");

  const commission = s.commissionType === "percent" ? percentOf(itemKobo, s.commissionRate) : s.commissionFixedKobo;
  const commissionKobo = Math.min(Math.max(commission, 0), itemKobo); // never more than the item itself

  const deliveryBaseKobo = riderKobo;
  const deliveryEarningKobo = deliveryEarning(riderKobo, s);

  return {
    itemKobo,
    commissionKobo,
    deliveryBaseKobo,
    deliveryEarningKobo,
    totalKobo: itemKobo + deliveryBaseKobo + deliveryEarningKobo,
    sellerPayoutKobo: itemKobo - commissionKobo,
    platformEarningKobo: commissionKobo + deliveryEarningKobo,
  };
}

/**
 * Deposits and withdrawals carry ONLY Paystack's own fee — CampusCycle adds nothing.
 * We never show a fee figure in advance (it can differ by card/bank/channel, and two different
 * numbers on screen would hurt trust). The customer pays exactly the amount they typed.
 *
 * Deposit: the wallet is credited with the amount paid MINUS the fee Paystack actually charged,
 * read from Paystack's verify response. This estimate (1.5% + ₦100 from ₦2,500, capped at ₦2,000)
 * is only a fallback if Paystack ever omits the fee.
 */
export function estimatePaystackDepositFee(paidKobo: number): number {
  const fee = Math.ceil(paidKobo * 0.015) + (paidKobo >= 250_000 ? 10_000 : 0);
  return Math.min(fee, 200_000);
}

/** Wallet credit for a deposit: amount paid minus Paystack's actual fee (never below zero). */
export function depositWalletCredit(paidKobo: number, paystackFeeKobo: number | null | undefined): number {
  const fee = typeof paystackFeeKobo === "number" && paystackFeeKobo >= 0 ? paystackFeeKobo : estimatePaystackDepositFee(paidKobo);
  return Math.max(0, paidKobo - fee);
}

/**
 * Withdrawal (Paystack transfer pricing): ₦10 up to ₦5,000, ₦25 up to ₦50,000, ₦50 above.
 * Taken from the withdrawal, so the bank receives amount − fee. CampusCycle adds nothing.
 */
export function withdrawalTransferFee(amountKobo: number): number {
  if (amountKobo <= 500_000) return 1_000;
  if (amountKobo <= 5_000_000) return 2_500;
  return 5_000;
}

/**
 * Prices a cart: one order per listing (unit price × quantity). With delivery, one rider carries
 * each seller's items, so that seller's quote is charged once, on their first item.
 * Used by both the cart page and the server, so the total shown is the total charged.
 * @param riderBySeller Chowdeck quote per seller id, or null for meetup.
 */
export function cartLines<T extends { sellerId: string; price: number; quantity: number }>(rows: T[], riderBySeller: Record<string, number> | null, s: FeeSettings): (T & { fees: OrderFees })[] {
  const charged = new Set<string>();
  return rows.map((r) => {
    const first = riderBySeller !== null && !charged.has(r.sellerId);
    if (first) charged.add(r.sellerId);
    return { ...r, fees: computeOrderFees(r.price * 100 * r.quantity, first ? (riderBySeller[r.sellerId] ?? 0) : 0, s) };
  });
}
