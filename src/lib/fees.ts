/**
 * How CampusCycle earns money on each escrow order. Pure functions (no I/O),
 * so they're easy to unit-test and to explain. All amounts in KOBO.
 *
 *   buyer pays   = item price + delivery base + delivery earning
 *   seller gets  = item price − commission + delivery base   (delivery base pays the rider)
 *   platform     = commission + delivery earning
 */
export type FeeSettings = {
  commissionType: "percent" | "fixed";
  commissionRate: number; // percent
  commissionFixedKobo: number;
  deliveryBaseFeeKobo: number;
  deliveryEarningType: "percent" | "fixed";
  deliveryEarningRate: number; // percent of delivery base
  deliveryEarningFixedKobo: number;
};

export type OrderFees = {
  itemKobo: number;
  commissionKobo: number;
  deliveryBaseKobo: number;
  deliveryEarningKobo: number;
  totalKobo: number;
  sellerPayoutKobo: number;
  platformEarningKobo: number;
};

function percentOf(amount: number, rate: number) {
  return Math.round((amount * rate) / 100);
}

export function computeOrderFees(itemKobo: number, withDelivery: boolean, s: FeeSettings): OrderFees {
  if (!Number.isInteger(itemKobo) || itemKobo <= 0) throw new Error("Item amount must be a positive whole number of kobo");

  const commission = s.commissionType === "percent" ? percentOf(itemKobo, s.commissionRate) : s.commissionFixedKobo;
  const commissionKobo = Math.min(Math.max(commission, 0), itemKobo); // never more than the item itself

  const deliveryBaseKobo = withDelivery ? s.deliveryBaseFeeKobo : 0;
  const deliveryEarningKobo = withDelivery
    ? s.deliveryEarningType === "percent"
      ? percentOf(deliveryBaseKobo, s.deliveryEarningRate)
      : s.deliveryEarningFixedKobo
    : 0;

  return {
    itemKobo,
    commissionKobo,
    deliveryBaseKobo,
    deliveryEarningKobo,
    totalKobo: itemKobo + deliveryBaseKobo + deliveryEarningKobo,
    sellerPayoutKobo: itemKobo - commissionKobo + deliveryBaseKobo,
    platformEarningKobo: commissionKobo + deliveryEarningKobo,
  };
}

/**
 * Deposits and withdrawals carry ONLY Paystack's own fee — CampusCycle adds nothing on top.
 *
 * Deposit (Paystack local card/bank pricing): 1.5% + ₦100, the ₦100 waived when the charge is
 * under ₦2,500, total fee capped at ₦2,000. The depositor pays it so the wallet gets the full amount.
 * Confirm current pricing on paystack.com/pricing before going live.
 */
export function depositProcessingFee(amountKobo: number): number {
  const CAP = 200_000;
  // Gross-up so that after Paystack's cut the wallet receives exactly amountKobo.
  let gross = Math.ceil(amountKobo / (1 - 0.015));
  if (gross >= 250_000) gross = Math.ceil((amountKobo + 10_000) / (1 - 0.015)); // ₦100 flat applies
  return Math.min(gross - amountKobo, CAP);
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
