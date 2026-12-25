/**
 * Chowdeck delivery rules. Run: npx tsx tests/unit/delivery.test.ts
 * (No test framework needed; exits with code 1 if any check fails.)
 */
import { createHmac } from "node:crypto";
import {
  defaultFault,
  riderAcceptedIn,
  sellerPaysRebook,
  deliveryIdFromReference,
  deliveryReference,
  friendlyQuoteError,
  isClosedForOrders,
  chowdeckAddressString,
  riderHoursCheck,
  isDuplicateReference,
  isDuplicateTrip,
  isValidChowdeckSignature,
  mapChowdeckStatus,
  sellerCanCancel,
  statusRank,
  toChowdeckPhone,
} from "../../src/lib/delivery-rules";

let failed = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? "PASS" : "FAIL"} ${name}`);
  if (!condition) failed++;
}

// Signatures: HMAC-SHA256 hex of the raw body.
const body = JSON.stringify({ category: "ORDER_PICKED_UP", payload: { reference: "x", status: "picked" } });
const good = createHmac("sha256", "secret").update(body).digest("hex");
check("valid signature accepted", isValidChowdeckSignature(body, good, "secret"));
check("uppercase hex accepted", isValidChowdeckSignature(body, good.toUpperCase(), "secret"));
check("tampered body rejected", !isValidChowdeckSignature(body.replace("picked", "completed"), good, "secret"));
check("wrong secret rejected", !isValidChowdeckSignature(body, good, "other"));
check("missing signature rejected", !isValidChowdeckSignature(body, null, "secret"));
check("no secret configured rejects everything", !isValidChowdeckSignature(body, good, undefined));
check("wrong-length signature rejected (no throw)", !isValidChowdeckSignature(body, "abc", "secret"));

// Status mapping: Relay GET statuses, webhook statuses and event names.
check("preparing → requested", mapChowdeckStatus("preparing") === "requested");
check("awaiting_pickup → awaiting_pickup", mapChowdeckStatus("awaiting_pickup") === "awaiting_pickup");
check("in_transit and picked → in_transit", mapChowdeckStatus("in_transit") === "in_transit" && mapChowdeckStatus("picked") === "in_transit");
check("success and completed → delivered", mapChowdeckStatus("success") === "delivered" && mapChowdeckStatus("COMPLETED") === "delivered");
check("rejected and cancelled → failed", mapChowdeckStatus("rejected") === "failed" && mapChowdeckStatus("cancelled") === "failed");
check("event name used when status is unknown", mapChowdeckStatus("weird", "ORDER_ARRIVED_AT_CUSTOMER_LOCATION") === "arrived");
check("unknown status and event → null (never guessed)", mapChowdeckStatus("weird", "SOMETHING") === null);

// Status only moves forward.
check("in_transit is after awaiting_pickup", statusRank("in_transit") > statusRank("awaiting_pickup"));
check("delivered is after arrived", statusRank("delivered") > statusRank("arrived"));

// Cancel and fault rules.
check("seller can cancel before pickup", sellerCanCancel("awaiting_pickup", false) && sellerCanCancel("awaiting_seller", false));
check("seller can't cancel after pickup", !sellerCanCancel("in_transit", true) && !sellerCanCancel("failed", true));
check("seller can't cancel mid-booking", !sellerCanCancel("booking", false));
check("failed before pickup, after a rider accepted, is the seller's fault", defaultFault(false, true) === "seller");
check("failed after pickup is the buyer's fault", defaultFault(true, true) === "buyer");
check("rejected before any rider accepted is nobody's fault", defaultFault(false, false) === null);
const t0 = new Date("2026-12-25T10:00:00Z"), t1 = new Date("2026-12-25T11:00:00Z");
check("re-booking costs the seller when the latest failure was theirs", sellerPaysRebook({ fault: "seller", faultAt: t1, failedAt: t1 }));
check("an older seller fault doesn't make a later no-rider re-booking cost them", !sellerPaysRebook({ fault: "seller", faultAt: t0, failedAt: t1 }));
check("no fault: re-booking is free", !sellerPaysRebook({ fault: null, faultAt: null, failedAt: t1 }));
check("rider accepted read from Chowdeck's timeline", riderAcceptedIn([{ action: "ORDER_CREATED" }, { action: "DRIVER_ACCEPTED_ORDER" }]) && !riderAcceptedIn([{ action: "ORDER_CREATED" }, { action: "VENDOR_ACCEPTED_ORDER" }]) && !riderAcceptedIn(undefined));

// References.
const id = "3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b";
check("reference carries the delivery id and attempt", deliveryReference(id, 2) === `${id}-2`);
check("delivery id read back from a reference", deliveryIdFromReference(`${id}-2`) === id);
check("foreign references ignored", deliveryIdFromReference("uxj6ztfjt2sstxwiap69") === null && deliveryIdFromReference(null) === null);

// Phones: Chowdeck wants 11 digits.
check("local number kept", toChowdeckPhone("0803 123 4567") === "08031234567");
check("+234 converted", toChowdeckPhone("+2348031234567") === "08031234567");
check("10 digits get a leading 0", toChowdeckPhone("8031234567") === "08031234567");
check("landline / junk rejected", toChowdeckPhone("01234") === null && toChowdeckPhone("") === null && toChowdeckPhone("05031234567") === null);

// Error messages depend on who's reading.
const srcErr = "Could not find coordinates for source address";
check("buyer told the seller's area can't be found", friendlyQuoteError(srcErr, "buyer").includes("seller's pickup area"));
check("seller told THEIR area can't be found", friendlyQuoteError(srcErr, "seller").includes("Use a street or area"));
check("buyer told their own area can't be found", friendlyQuoteError("Could not find coordinates for destination address", "buyer").includes("Use a street or area"));
check("unknown error gets a generic message", friendlyQuoteError("Vendor not found").includes("couldn't get a delivery price"));

// Typed areas get the campus town so Chowdeck's map search stays local.
check("bare name gets Ojo, Lagos", chowdeckAddressString("Unity Hostel") === "Unity Hostel, Ojo, Lagos");
check("Ojo already there gets Lagos", chowdeckAddressString("Iba Road, Ojo") === "Iba Road, Ojo, Lagos");
check("Lagos already there is left alone", chowdeckAddressString("Festac Town, Lagos") === "Festac Town, Lagos");
check("trailing commas and spaces tidied", chowdeckAddressString("LASU main gate, ") === "LASU main gate, Ojo, Lagos");
check("'Ojota' isn't mistaken for Ojo", chowdeckAddressString("Ojota") === "Ojota, Ojo, Lagos");

// Rider hours (Lagos is UTC+1). Chowdeck sends { default: { opening: "0800", closing: "2100" } }.
const hours = { default: { opening: "0800", closing: "2100" } };
const lagos = (iso: string) => new Date(`${iso}+01:00`);
check("open at noon", riderHoursCheck(hours, lagos("2026-12-22T12:00:00")).open);
check("open right at opening", riderHoursCheck(hours, lagos("2026-12-22T08:00:00")).open);
const early = riderHoursCheck(hours, lagos("2026-12-22T04:32:00"));
check("closed before 8am, says from 8am", !early.open && early.message.includes("again from 8am") && early.message.includes("8am to 9pm"));
const late = riderHoursCheck(hours, lagos("2026-12-22T21:00:00"));
check("closed at closing time, says tomorrow", !late.open && late.message.includes("tomorrow from 8am"));
check("missing hours count as open", riderHoursCheck(undefined).open && riderHoursCheck({}).open);
check("junk hours count as open", riderHoursCheck({ default: { opening: "8am", closing: "9pm" } }).open);
const dayOff = riderHoursCheck({ default: hours.default, tuesday: { opening: "0800", closing: "2100", is_open: false } }, lagos("2026-12-22T12:00:00"));
check("a day marked closed is closed", !dayOff.open && dayOff.message.includes("today"));
// The sandbox sends a flat, overnight window: { opening: "0800", closing: "0500" }.
const sandbox = { opening: "0800", closing: "0500" };
check("sandbox flat hours: open at noon", riderHoursCheck(sandbox, lagos("2026-12-22T12:00:00")).open);
check("sandbox overnight: open at 1am", riderHoursCheck(sandbox, lagos("2026-12-22T01:00:00")).open);
const sbxClosed = riderHoursCheck(sandbox, lagos("2026-12-22T06:00:00"));
check("sandbox overnight: closed at 6am, says from 8am", !sbxClosed.open && sbxClosed.message.includes("again from 8am") && !sbxClosed.message.includes("tomorrow"));
check("same opening and closing means all day", riderHoursCheck({ opening: "0000", closing: "0000" }, lagos("2026-12-22T03:00:00")).open);
// Real sandbox webhooks: ORDER_CREATED arrives with status "abandoned" (payment not yet confirmed); it means booked.
check("ORDER_CREATED with status 'abandoned' counts as requested", mapChowdeckStatus("abandoned", "ORDER_CREATED") === "requested");
check("duplicate reference recognised", isDuplicateReference("Possible duplicate order. Please send unique reference") && !isDuplicateReference("Possible duplicate order detected"));
check("duplicate trip recognised", isDuplicateTrip("Possible duplicate order detected") && !isDuplicateTrip("Possible duplicate order. Please send unique reference"));
check("Chowdeck's closed wording recognised", isClosedForOrders("Sorry, we are not taking orders at this moment") && !isClosedForOrders("Vendor not found"));

console.log(failed ? `\n${failed} failed` : "\nAll delivery checks passed");
process.exit(failed ? 1 : 0);
