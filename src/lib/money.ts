/**
 * Money helpers.
 *
 * - Listing prices are stored as whole naira (integers).
 * - Anything sent to Paystack is in kobo (₦1 = 100 kobo), as Paystack requires.
 * Integers everywhere avoid floating‑point rounding errors.
 */

const nairaFormatter = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/** 150000 → "₦150,000" */
export function formatNaira(amountInNaira: number): string {
  return nairaFormatter.format(amountInNaira);
}

/** 60000 kobo → "₦600" */
export function formatKobo(amountInKobo: number): string {
  return formatNaira(Math.round(amountInKobo / 100));
}

export function nairaToKobo(amountInNaira: number): number {
  if (!Number.isInteger(amountInNaira)) {
    throw new Error("Naira amount must be a whole number");
  }
  return amountInNaira * 100;
}

/**
 * Platform commission on a transaction, in kobo.
 * `ratePercent` is e.g. 5 for 5%. Rounded to the nearest kobo (half up).
 */
export function calculateCommission(amountInKobo: number, ratePercent: number): number {
  if (!Number.isInteger(amountInKobo) || amountInKobo < 0) {
    throw new Error("Amount must be a non-negative integer in kobo");
  }
  if (ratePercent < 0 || ratePercent > 100) {
    throw new Error("Commission rate must be between 0 and 100");
  }
  return Math.round((amountInKobo * ratePercent) / 100);
}
