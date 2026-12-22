"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cartItems, deliveries, products } from "@/db/schema";
import { writeAudit } from "@/lib/audit";
import { checkPin } from "@/lib/pin";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";
import { priceFor } from "@/features/orders/pricing";
import { bookRider, buyerRedeliver, cancelRiderAtChowdeck, closeDelivery, quoteForSeller, redeliveryQuote, setFault, syncDelivery } from "./service";
import { topUpIfLow } from "./topup";

type Result = { ok: true; message?: string } | { ok: false; error: string };

const coord = (min: number, max: number) => z.number().min(min).max(max).nullable().optional().default(null);
const placeSchema = {
  area: z.string().trim().max(150).default(""),
  lat: coord(-90, 90),
  lng: coord(-180, 180),
};

function placeOk(p: { area: string; lat: number | null; lng: number | null }) {
  if ((p.lat == null) !== (p.lng == null)) p.lat = p.lng = null;
  return p.area.length >= 3 || p.lat != null;
}

async function quoteGuard() {
  const guard = await guardAction("user");
  if (!guard.ok) return guard;
  if (!(await consumeRateLimit(`quote:${guard.user.id}`, 60, 60 * 60))) return { ok: false as const, error: "Too many price checks. Try again in a few minutes." };
  return guard;
}

const singleQuoteSchema = z.object({ productId: z.uuid(), quantity: z.coerce.number().int().min(1).max(999), offerId: z.union([z.uuid(), z.literal("")]).default(""), ...placeSchema });

/** Checkout: what the Chowdeck rider costs from this listing's seller to the buyer's area. */
export async function quoteDeliveryAction(input: z.input<typeof singleQuoteSchema>): Promise<{ ok: true; riderKobo: number } | { ok: false; error: string }> {
  const guard = await quoteGuard();
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = singleQuoteSchema.safeParse(input);
  if (!parsed.success || !placeOk(parsed.data)) return { ok: false, error: 'Enter a street or area (e.g. "Iba Road, Ojo"), or use your current location.' };
  const d = parsed.data;
  const [product] = await db.select({ sellerId: products.sellerId, price: products.price }).from(products).where(and(eq(products.id, d.productId), isNull(products.deletedAt)));
  if (!product) return { ok: false, error: "This item is no longer available." };
  const unit = await priceFor(guard.user.id, d.productId, product.price, d.offerId);
  const q = await quoteForSeller(product.sellerId, d, unit * 100 * d.quantity);
  return q.ok ? { ok: true, riderKobo: q.riderKobo } : q;
}

/** Cart: one rider per seller, so one quote per seller. */
export async function quoteCartDeliveryAction(input: z.input<z.ZodObject<typeof placeSchema>>): Promise<{ ok: true; riderBySeller: Record<string, number> } | { ok: false; error: string }> {
  const guard = await quoteGuard();
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = z.object(placeSchema).safeParse(input);
  if (!parsed.success || !placeOk(parsed.data)) return { ok: false, error: 'Enter a street or area (e.g. "Iba Road, Ojo"), or use your current location.' };
  const rows = await db
    .select({ sellerId: products.sellerId, title: products.title, price: products.price, quantity: cartItems.quantity })
    .from(cartItems)
    .innerJoin(products, eq(products.id, cartItems.productId))
    .where(and(eq(cartItems.userId, guard.user.id), isNull(products.deletedAt), eq(products.status, "active")));
  const sellers = [...new Set(rows.map((r) => r.sellerId))];
  const riderBySeller: Record<string, number> = {};
  const results = await Promise.all(
    sellers.map(async (sellerId) => {
      const value = rows.filter((r) => r.sellerId === sellerId).reduce((s, r) => s + r.price * 100 * r.quantity, 0);
      return { sellerId, q: await quoteForSeller(sellerId, parsed.data, value) };
    })
  );
  for (const r of results) {
    if (!r.q.ok) return { ok: false, error: `"${rows.find((x) => x.sellerId === r.sellerId)?.title}": ${r.q.error}` };
    riderBySeller[r.sellerId] = r.q.riderKobo;
  }
  return { ok: true, riderBySeller };
}

const bookSchema = z.object({
  deliveryId: z.uuid(),
  ...placeSchema,
  directions: z.string().trim().max(300).default(""),
  phone: z.string().trim().max(20),
});

/** Seller: the item is ready, book the rider (also used to re-book after a failed pickup). */
export async function requestRiderAction(input: z.input<typeof bookSchema>): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  const parsed = bookSchema.safeParse(input);
  if (!parsed.success || !placeOk(parsed.data)) return { ok: false, error: "Enter the street or area the rider should come to, and your phone number." };
  if (!(await consumeRateLimit(`book:${guard.user.id}`, 15, 60 * 60))) return { ok: false, error: "Too many attempts. Try again later." };
  const d = parsed.data;
  const res = await bookRider(d.deliveryId, guard.user.id, { name: guard.user.name, area: d.area, directions: d.directions, phone: d.phone, lat: d.lat, lng: d.lng });
  revalidatePath("/dashboard/orders");
  return res;
}

/** Buyer: price of another attempt after the rider couldn't reach them. */
export async function redeliveryQuoteAction(deliveryId: string): Promise<{ ok: true; amountKobo: number } | { ok: false; error: string }> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!/^[0-9a-f-]{36}$/i.test(deliveryId)) return { ok: false, error: "Delivery not found." };
  const [d] = await db.select().from(deliveries).where(eq(deliveries.id, deliveryId));
  if (!d || d.buyerId !== guard.user.id) return { ok: false, error: "Delivery not found." };
  const q = await redeliveryQuote(d);
  return q.ok ? { ok: true, amountKobo: q.amountKobo } : q;
}

/** Buyer pays for a redelivery from their wallet (with their transaction PIN). */
export async function redeliverAction(deliveryId: string, expectedKobo: number, pin: string): Promise<Result & { needsPin?: boolean; amountKobo?: number }> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (!/^[0-9a-f-]{36}$/i.test(deliveryId) || !Number.isInteger(expectedKobo)) return { ok: false, error: "Delivery not found." };
  const pinCheck = await checkPin(guard.user.id, pin);
  if (!pinCheck.ok) return { ok: false, error: pinCheck.error, needsPin: pinCheck.needsPin };
  const res = await buyerRedeliver(deliveryId, guard.user.id, expectedKobo);
  revalidatePath("/dashboard/orders");
  return res;
}

/* ------------------------------------------------------------------ admin */

async function adminDelivery(deliveryId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(deliveryId)) return null;
  const [d] = await db.select().from(deliveries).where(eq(deliveries.id, deliveryId));
  return d ?? null;
}

/** Ask Chowdeck for the latest state of one delivery now. */
export async function adminRefreshDeliveryAction(deliveryId: string): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  const d = await adminDelivery(deliveryId);
  if (!d) return { ok: false, error: "Delivery not found." };
  if (!d.reference) return { ok: false, error: "No rider has been booked yet." };
  await db.update(deliveries).set({ lastSyncedAt: null }).where(eq(deliveries.id, d.id));
  const changed = await syncDelivery(d.id);
  revalidatePath("/admin/deliveries");
  return { ok: true, message: changed ? "Updated from Chowdeck." : "Checked with Chowdeck: no change." };
}

/** Cancel the booked rider (before pickup). The orders stay held: decide release/refund on Orders & disputes. */
export async function adminCancelRiderAction(deliveryId: string, note: string): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (note.trim().length < 5) return { ok: false, error: "Add a short note explaining why." };
  const d = await adminDelivery(deliveryId);
  if (!d) return { ok: false, error: "Delivery not found." };
  if (d.pickedUpAt) return { ok: false, error: "The rider already has the item, so it can't be cancelled." };
  const res = await cancelRiderAtChowdeck(d, `Cancelled by CampusCycle: ${note}`);
  if (!res.ok) return res;
  await closeDelivery(d.id, null, `Cancelled by an admin: ${note}`);
  await db.transaction((tx) => writeAudit(tx, guard.user, { action: "delivery.cancel", targetTable: "deliveries", targetId: d.id, before: { status: d.status }, after: { status: "cancelled" }, reason: note }));
  revalidatePath("/admin/deliveries");
  return { ok: true, message: "Rider cancelled. Now refund or release the order on Orders & disputes." };
}

/** Change who was at fault (each fault is a strike). Clearing a seller's fault gives their re-booking penalty back. */
export async function adminSetFaultAction(deliveryId: string, fault: "seller" | "buyer" | "rider" | "none", note: string): Promise<Result> {
  const guard = await guardAction("admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  if (note.trim().length < 5) return { ok: false, error: "Add a short note explaining why." };
  const d = await adminDelivery(deliveryId);
  if (!d) return { ok: false, error: "Delivery not found." };
  const next = fault === "none" ? null : fault;
  await setFault(d.id, next, note);
  await db.transaction((tx) => writeAudit(tx, guard.user, { action: "delivery.fault", targetTable: "deliveries", targetId: d.id, before: { fault: d.fault, sellerPenaltyKobo: d.sellerPenaltyKobo }, after: { fault: next }, reason: note }));
  revalidatePath("/admin/deliveries");
  return { ok: true, message: next ? `Marked as the ${next}'s fault.` : "Fault cleared (no strike)." };
}

/** Super admin: send a top-up to the Chowdeck wallet now, whatever the balance. */
export async function adminTopUpNowAction(): Promise<Result> {
  const guard = await guardAction("super-admin");
  if (!guard.ok) return { ok: false, error: guard.error };
  const res = await topUpIfLow(`manual, by ${guard.user.email}`, true);
  await db.transaction((tx) => writeAudit(tx, guard.user, { action: "chowdeck.top_up", targetTable: "chowdeck_top_ups", targetId: "-", after: { status: res.status }, reason: res.message }));
  revalidatePath("/admin/deliveries");
  return res.status === "sent" || res.status === "skipped" ? { ok: true, message: res.message } : { ok: false, error: res.message };
}
