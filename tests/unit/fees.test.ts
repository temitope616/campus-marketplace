/**
 * Fee calculation checks. Run: npx tsx tests/unit/fees.test.ts
 * (No test framework needed; exits with code 1 if any check fails.)
 */
import { cartLines, computeOrderFees, depositWalletCredit, estimatePaystackDepositFee, withdrawalTransferFee, type FeeSettings } from "../../src/lib/fees";

const base: FeeSettings = {
  commissionType: "percent",
  commissionRate: 5,
  commissionFixedKobo: 0,
  deliveryEarningType: "fixed",
  deliveryEarningRate: 0,
  deliveryEarningFixedKobo: 20_000,
};

let failed = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? "PASS" : "FAIL"} ${name}`);
  if (!condition) failed++;
}

const RIDER = 150_000; // a ₦1,500 Chowdeck quote

const meetup = computeOrderFees(5_000_000, 0, base);
check("5% commission on ₦50,000 is ₦2,500; seller gets ₦47,500", meetup.commissionKobo === 250_000 && meetup.sellerPayoutKobo === 4_750_000 && meetup.totalKobo === 5_000_000);

const delivery = computeOrderFees(5_000_000, RIDER, base);
check("delivery: buyer pays ₦50,000 + ₦1,500 quote + ₦200 markup", delivery.totalKobo === 5_170_000);
check("delivery: seller still gets item − commission (CampusCycle pays the rider)", delivery.sellerPayoutKobo === 4_750_000);
check("delivery: platform earns ₦2,500 + ₦200", delivery.platformEarningKobo === 270_000);
check("delivery: total = seller + platform + rider cost", delivery.totalKobo === delivery.sellerPayoutKobo + delivery.platformEarningKobo + delivery.deliveryBaseKobo);

const fixedHuge = computeOrderFees(200_000, 0, { ...base, commissionType: "fixed", commissionFixedKobo: 500_000 });
check("fixed fee never exceeds the item price", fixedHuge.commissionKobo === 200_000 && fixedHuge.sellerPayoutKobo === 0);

const pctDelivery = computeOrderFees(5_000_000, RIDER, { ...base, deliveryEarningType: "percent", deliveryEarningRate: 10 });
check("10% of a ₦1,500 quote is ₦150", pctDelivery.deliveryEarningKobo === 15_000);
check("no delivery earning without a delivery", computeOrderFees(5_000_000, 0, base).deliveryEarningKobo === 0);

check("money balances on every order: total = seller + platform + rider", [meetup, delivery, fixedHuge, pctDelivery].every((f) => f.totalKobo === f.sellerPayoutKobo + f.platformEarningKobo + f.deliveryBaseKobo));

check("wallet gets amount minus Paystack's real fee", depositWalletCredit(500_000, 17_500) === 482_500);
check("falls back to estimate when Paystack omits the fee", depositWalletCredit(500_000, null) === 500_000 - estimatePaystackDepositFee(500_000));
check("estimate capped at ₦2,000", estimatePaystackDepositFee(100_000_000) === 200_000);
check("no ₦100 flat fee under ₦2,500", estimatePaystackDepositFee(200_000) === 3_000);
check("transfer fee tiers ₦10/₦25/₦50", withdrawalTransferFee(500_000) === 1_000 && withdrawalTransferFee(500_100) === 2_500 && withdrawalTransferFee(5_000_100) === 5_000);

const two = computeOrderFees(2 * 1_000_000, 0, base);
check("quantity: 2 shoes at ₦10,000 cost ₦20,000", two.totalKobo === 2_000_000 && two.sellerPayoutKobo === 1_900_000);

const cart = cartLines(
  [
    { sellerId: "A", price: 10_000, quantity: 2 },
    { sellerId: "A", price: 5_000, quantity: 1 },
    { sellerId: "B", price: 3_000, quantity: 3 },
  ],
  { A: 150_000, B: 120_000 },
  base
);
const cartTotal = cart.reduce((s, l) => s + l.fees.totalKobo, 0);
check("cart: each seller's quote charged once (A, B), not per item", cart[0].fees.deliveryBaseKobo === 150_000 && cart[1].fees.deliveryBaseKobo === 0 && cart[2].fees.deliveryBaseKobo === 120_000);
check("cart: total = ₦34,000 + (₦1,500 + ₦200) + (₦1,200 + ₦200)", cartTotal === 3_400_000 + 170_000 + 140_000);
check("cart: meetup has no delivery fee", cartLines([{ sellerId: "A", price: 1_000, quantity: 2 }], null, base)[0].fees.totalKobo === 200_000);

let threw = false;
try {
  computeOrderFees(0, 0, base);
} catch {
  threw = true;
}
check("rejects a zero amount", threw);

console.log(failed ? `\n${failed} failed` : "\nAll fee checks passed");
process.exit(failed ? 1 : 0);
