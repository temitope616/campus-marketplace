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
 * Card/bank processing fee charged by Paystack on deposits, passed on to the depositor
 * so the full amount lands in their wallet. Based on Paystack's published Nigerian local
 * pricing (1.5% + ₦100, ₦100 waived under ₦2,500, capped at ₦2,000) — confirm current
 * pricing on paystack.com before going live.
 */
export function depositProcessingFee(amountKobo: number): number {
  const flat = amountKobo < 250_000 ? 0 : 10_000;
  // Gross-up so that after Paystack's cut the wallet receives exactly amountKobo.
  const gross = Math.ceil((amountKobo + flat) / (1 - 0.015));
  return Math.min(gross - amountKobo, 200_000);
}
