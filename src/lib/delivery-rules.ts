/**
 * Chowdeck delivery rules as pure functions (no I/O), so they're easy to unit-test.
 * The API client is in ./chowdeck.ts; the database flow in src/features/delivery/.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type DeliveryStatus =
  | "awaiting_seller"
  | "booking"
  | "requested"
  | "awaiting_pickup"
  | "in_transit"
  | "arrived"
  | "delivered"
  | "failed"
  | "cancelled";

/** How far along the rider is. Status changes only ever move forward (retries and late webhooks are ignored). */
const RANK: Record<DeliveryStatus, number> = {
  awaiting_seller: 0,
  booking: 1,
  requested: 2,
  awaiting_pickup: 3,
  in_transit: 4,
  arrived: 5,
  delivered: 6,
  failed: 7,
  cancelled: 8,
};

export function statusRank(s: DeliveryStatus) {
  return RANK[s];
}

/** A rider is booked and the trip hasn't ended: worth checking with Chowdeck. */
export const ACTIVE_STATUSES: DeliveryStatus[] = ["booking", "requested", "awaiting_pickup", "in_transit", "arrived"];

/** The seller may still cancel (the rider doesn't have the item yet). */
export function sellerCanCancel(s: DeliveryStatus, pickedUp: boolean) {
  return !pickedUp && ["awaiting_seller", "requested", "awaiting_pickup", "failed"].includes(s);
}

/**
 * Translate whatever Chowdeck reports into our status. Relay's GET status values
 * (preparing, awaiting_pickup, in_transit, success, rejected) differ from the webhook values
 * (preparing, picked, arrived, completed …) and event names (ORDER_PICKED_UP …), so all are accepted.
 * Returns null for anything unknown: it is stored and logged, never guessed.
 */
export function mapChowdeckStatus(status?: string | null, category?: string | null): DeliveryStatus | null {
  const s = (status ?? "").toLowerCase().trim();
  const byStatus: Record<string, DeliveryStatus> = {
    preparing: "requested",
    pending: "requested",
    created: "requested",
    assigned: "requested",
    accepted: "requested",
    awaiting_pickup: "awaiting_pickup",
    in_transit: "in_transit",
    picked: "in_transit",
    picked_up: "in_transit",
    arrived: "arrived",
    success: "delivered",
    completed: "delivered",
    delivered: "delivered",
    rejected: "failed",
    failed: "failed",
    cancelled: "failed",
    canceled: "failed",
  };
  if (byStatus[s]) return byStatus[s];
  const byEvent: Record<string, DeliveryStatus> = {
    ORDER_CREATED: "requested",
    ORDER_ASSIGNED: "requested",
    ORDER_AWAITING_PICKUP: "awaiting_pickup",
    ORDER_PICKED_UP: "in_transit",
    ORDER_ARRIVED_AT_CUSTOMER_LOCATION: "arrived",
    ORDER_COMPLETE: "delivered",
    ORDER_COMPLETED: "delivered",
    ORDER_CANCELLED: "failed",
    ORDER_REJECTED: "failed",
  };
  return byEvent[(category ?? "").toUpperCase().trim()] ?? null;
}

/**
 * Default fault when a delivery fails. Admins can change it.
 * - After pickup: the buyer couldn't be reached.
 * - Before pickup, after a rider accepted: the seller wasn't ready.
 * - Before any rider accepted: Chowdeck found no rider, so nobody is at fault (no strike, free re-booking).
 */
export function defaultFault(pickedUp: boolean, riderAssigned: boolean): "seller" | "buyer" | null {
  if (pickedUp) return "buyer";
  return riderAssigned ? "seller" : null;
}

/**
 * A re-booking after a failed pickup costs the seller only when the LATEST failure was their fault.
 * (A delivery can fail twice; an older seller fault must not make a later no-rider re-booking cost them.)
 */
export function sellerPaysRebook(d: { fault: string | null; faultAt: Date | null; failedAt: Date | null }): boolean {
  return d.fault === "seller" && d.faultAt !== null && d.failedAt !== null && d.faultAt.getTime() >= d.failedAt.getTime();
}

/** Did a rider accept the booking? Chowdeck's timeline gets a DRIVER_ACCEPTED_ORDER step once one does. */
export function riderAcceptedIn(timeline: unknown): boolean {
  return Array.isArray(timeline) && timeline.some((step: unknown) => typeof step === "object" && step !== null && "action" in step && /DRIVER_ACCEPTED/i.test(String(step.action)));
}

/** Strikes inside this window count towards the admin alert. */
export const STRIKE_WINDOW_DAYS = 30;
export const STRIKE_ALERT_AT = 3;

/** Money is released this long after a PIN-confirmed delivery, unless the buyer reports a problem. */
export const RELEASE_AFTER_DELIVERY_HOURS = 24;
/** A paid delivery order is cancelled (and refunded) if the seller doesn't request a rider in time. */
export const SELLER_REQUEST_DEADLINE_DAYS = 3;
/** A failed delivery stays open this long for the buyer to pay for a redelivery before admins are told. */
export const REDELIVERY_WINDOW_HOURS = 48;

/**
 * Chowdeck's available_delivery_hours. Live sends { default: { opening, closing }, monday?: {...} };
 * the sandbox sends a flat { opening, closing }. Read with windowFor().
 */
type Hours = Record<string, unknown>;
type HoursWindow = { opening?: unknown; closing?: unknown; is_open?: unknown };
const isWindow = (v: unknown): v is HoursWindow => typeof v === "object" && v !== null;

/** The hours that apply on `day`: that day's entry, else "default", else the flat sandbox shape. */
function windowFor(hours: Hours | undefined, day: string): { window: HoursWindow; ownDay: boolean } | undefined {
  if (!hours) return undefined;
  if (isWindow(hours[day])) return { window: hours[day], ownDay: true };
  if (isWindow(hours.default)) return { window: hours.default, ownDay: false };
  if ("opening" in hours || "closing" in hours) return { window: hours, ownDay: false };
  return undefined;
}
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** "0800" → "8am", "2130" → "9:30pm". */
function clock(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  const m = hhmm.slice(2, 4);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m === "00" ? "" : `:${m}`}${h < 12 ? "am" : "pm"}`;
}

/**
 * Are Chowdeck riders working right now (Lagos time)? Uses today's hours if Chowdeck sends them,
 * otherwise "default". Missing or unreadable hours count as open, so Chowdeck has the final say.
 * Returns the message to show when closed.
 */
export function riderHoursCheck(hours: Hours | undefined, now = new Date()): { open: true } | { open: false; message: string } {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
  const day = String(parts.weekday).toLowerCase();
  const today = windowFor(hours, day);
  const valid = (t: unknown): t is string => typeof t === "string" && /^\d{4}$/.test(t);
  if (!today) return { open: true };
  const { opening, closing } = today.window;
  if (!valid(opening) || !valid(closing)) return { open: true };
  const span = `${clock(opening)} to ${clock(closing)}`;
  if (today.ownDay && today.window.is_open === false) return { open: false, message: `Chowdeck riders aren't working today. Try again tomorrow (riders work ${span}).` };
  if (opening === closing) return { open: true }; // all day
  const nowHm = `${parts.hour}${parts.minute}`;
  // An overnight window (the sandbox sends 0800 to 0500) wraps past midnight.
  const overnight = closing < opening;
  const isOpen = overnight ? nowHm >= opening || nowHm < closing : nowHm >= opening && nowHm < closing;
  if (isOpen) return { open: true };
  let when = `from ${clock(opening)}`;
  if (!overnight && nowHm >= closing) {
    const next = windowFor(hours, DAYS[(DAYS.indexOf(day) + 1) % 7])?.window.opening;
    when = `tomorrow from ${clock(valid(next) ? next : opening)}`;
  }
  return { open: false, message: `Chowdeck riders work ${span}. Request a rider again ${when}.` };
}

/**
 * Chowdeck has two "duplicate" refusals (checked in the sandbox, Dec 2026):
 * - "Possible duplicate order. Please send unique reference": this reference was already booked (e.g. a retry
 *   after a timeout), so the booking exists and can be fetched.
 * - "Possible duplicate order detected": another ACTIVE delivery has the same pickup, drop-off and phone numbers.
 *   Different notes, PIN or item type don't help; it clears once that delivery ends.
 */
export function isDuplicateReference(message: string): boolean {
  return /unique reference/i.test(message);
}
export function isDuplicateTrip(message: string): boolean {
  return /duplicate order detected/i.test(message);
}

/** Our Chowdeck reference for a booking. Chowdeck refuses a reference twice, so each re-booking gets a new one. */
export function deliveryReference(deliveryId: string, attempt: number) {
  return `${deliveryId}-${attempt}`;
}

/** The delivery id inside one of our references, or null for references we didn't make. */
export function deliveryIdFromReference(reference: string | null | undefined): string | null {
  const m = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-\d+$/i.exec(reference ?? "");
  return m ? m[1].toLowerCase() : null;
}

/** Chowdeck wants an 11-digit local number (0XXXXXXXXXX). Returns null when it isn't a valid Nigerian mobile number. */
export function toChowdeckPhone(phone: string | null | undefined): string | null {
  let d = (phone ?? "").replace(/\D/g, "");
  if (d.startsWith("234")) d = `0${d.slice(3)}`;
  if (d.length === 10 && /^[789]/.test(d)) d = `0${d}`;
  return /^0[789][01]\d{8}$/.test(d) ? d : null;
}

/** Webhook check: HMAC-SHA256 of the raw body, hex, compared in constant time (Chowdeck's documented scheme). */
export function isValidChowdeckSignature(rawBody: string, signature: string | null, secret: string | undefined): boolean {
  if (!secret || !signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}

const FIND_HINT = 'Use a street or area name (like "Iba Road, Ojo"; hostel names alone can\'t be found), or tap "Use my current location".';

/**
 * Turn Chowdeck's quote errors into something a student understands. "Source" is the seller's
 * pickup and "destination" the buyer's drop-off; `viewer` is who is reading the message.
 */
export function friendlyQuoteError(message: string, viewer: "buyer" | "seller" = "buyer"): string {
  const m = message.toLowerCase();
  const pickupSide = m.includes("source") || m.includes("pick up") || m.includes("pickup");
  const mine = (viewer === "seller") === pickupSide;
  if (m.includes("could not find coordinates") || m.includes("can not pick up") || m.includes("cannot pick up") || m.includes("can not deliver") || m.includes("cannot deliver")) {
    if (mine) return `Chowdeck can't find or reach that street or area. ${FIND_HINT}`;
    return viewer === "buyer"
      ? "Chowdeck can't find or reach the seller's pickup area. Choose meetup, or ask the seller to update their street or area in Settings."
      : "Chowdeck can't find or reach the buyer's area. Message the buyer in chat, or contact CampusCycle support.";
  }
  return "We couldn't get a delivery price from Chowdeck right now. Try again in a moment, or choose meetup.";
}

/**
 * Typed areas are sent to Chowdeck's map search with the campus town added. Without it, vague names
 * match far away (tested: "Unity Hostel" priced ₦15,200, "Unity Hostel, Ojo, Lagos" ₦2,800), and
 * unknown text falls back to central Ojo instead of somewhere else in Nigeria.
 */
export function chowdeckAddressString(area: string): string {
  const a = area.trim().replace(/[\s,]+$/, "");
  if (/\blagos\b/i.test(a)) return a;
  if (/\bojo\b/i.test(a)) return `${a}, Lagos`;
  return `${a}, Ojo, Lagos`;
}

/** Chowdeck refuses bookings outside rider hours with this (or similar) wording. */
export function isClosedForOrders(message: string): boolean {
  return /not taking orders|closed|outside .*hours/i.test(message);
}
