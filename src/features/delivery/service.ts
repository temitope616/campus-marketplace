/**
 * Chowdeck delivery flow. CampusCycle books and pays the rider from its Chowdeck Relay wallet;
 * the buyer already paid the rider cost at checkout (held with the order).
 *
 *   paid → seller taps "Request a rider" (bookRider) → Chowdeck reports progress by webhook,
 *   or we ask (syncDelivery) → delivered (PIN given) → money released 24h later.
 *
 * Every status change goes through applyDeliveryStatus(), which locks the row and only moves
 * forward, so duplicate or late webhooks can't undo anything.
 */
import "server-only";
import { randomInt } from "node:crypto";
import { after } from "next/server";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { deliveries, deliveryEvents, profiles, transactions, user } from "@/db/schema";
import { notify, pushAdminsLater, type Tx } from "@/lib/audit";
import {
  cancelDelivery,
  ChowdeckError,
  createDelivery,
  getDelivery,
  getDeliveryFee,
  getRedeliveryFee,
  getWalletBalance,
  isChowdeckConfigured,
  requestRedelivery,
  type DeliveryHours,
  type Place,
} from "@/lib/chowdeck";
import {
  ACTIVE_STATUSES,
  defaultFault,
  riderAcceptedIn,
  sellerPaysRebook,
  deliveryIdFromReference,
  deliveryReference,
  friendlyQuoteError,
  isClosedForOrders,
  isDuplicateReference,
  isDuplicateTrip,
  mapChowdeckStatus,
  REDELIVERY_WINDOW_HOURS,
  RELEASE_AFTER_DELIVERY_HOURS,
  riderHoursCheck,
  SELLER_REQUEST_DEADLINE_DAYS,
  statusRank,
  STRIKE_ALERT_AT,
  STRIKE_WINDOW_DAYS,
  toChowdeckPhone,
  type DeliveryStatus,
} from "@/lib/delivery-rules";
import { formatKobo } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { InsufficientFundsError, moveMoney } from "@/features/wallet/ledger";
import { refundOrder, releaseDueOrders } from "@/features/orders/service";
import { topUpIfLow } from "./topup";

type DeliveryRow = typeof deliveries.$inferSelect;
type Fault = "seller" | "buyer" | "rider";

export type DropOff = { area: string; directions: string; phone: string; lat: number | null; lng: number | null };
export type Pickup = DropOff & { name: string };

const ORDERS_LINK = "/dashboard/orders";

/* ------------------------------------------------------------------ quotes */

/** The seller's saved pickup details (street/area for the map, hostel directions for the rider). */
export async function sellerPickup(sellerId: string): Promise<Pickup | null> {
  const [p] = await db
    .select({ name: user.name, area: profiles.deliveryArea, address: profiles.address, lat: profiles.addressLat, lng: profiles.addressLng, whatsapp: profiles.whatsappNumber, phone: profiles.phone })
    .from(profiles)
    .innerJoin(user, eq(user.id, profiles.userId))
    .where(eq(profiles.userId, sellerId));
  if (!p) return null;
  const area = p.area || p.address || "";
  if (!area && (p.lat == null || p.lng == null)) return null;
  return { name: p.name, area, directions: p.address ?? "", phone: p.whatsapp || p.phone || "", lat: p.lat, lng: p.lng };
}

export type Quote = { ok: true; riderKobo: number; feeId: string; hours?: DeliveryHours } | { ok: false; error: string };

/** Ask Chowdeck what a rider costs. Errors are turned into plain messages for students. */
export async function quoteRider(pickup: Place, dropoff: Place, itemValueKobo: number, viewer: "buyer" | "seller" = "buyer"): Promise<Quote> {
  if (!isChowdeckConfigured()) return { ok: false, error: "Chowdeck delivery isn't available right now. Choose meetup instead." };
  try {
    const fee = await getDeliveryFee({ pickup, dropoff, itemValueKobo });
    if (!Number.isInteger(fee.total_amount) || fee.total_amount <= 0) return { ok: false, error: "Chowdeck returned an invalid price. Try again." };
    return { ok: true, riderKobo: fee.total_amount, feeId: String(fee.id), hours: fee.available_delivery_hours };
  } catch (error) {
    if (error instanceof ChowdeckError) {
      console.error("Chowdeck quote failed", error.status, error.message);
      return { ok: false, error: friendlyQuoteError(error.message, viewer) };
    }
    throw error;
  }
}

/** Quote one seller → buyer delivery at checkout. */
export async function quoteForSeller(sellerId: string, dropoff: Pick<DropOff, "area" | "lat" | "lng">, itemValueKobo: number): Promise<Quote> {
  const pickup = await sellerPickup(sellerId);
  if (!pickup) return { ok: false, error: "This seller hasn't added a pickup address yet, so delivery isn't available. Choose meetup or message them." };
  return quoteRider(pickup, dropoff, itemValueKobo);
}

/* ------------------------------------------------------------- at checkout */

/** Create the delivery row for a paid order (inside the checkout transaction). The rider is booked later by the seller. */
export async function insertDelivery(
  tx: Tx,
  input: { buyerId: string; sellerId: string; dropoff: DropOff; itemType: string; itemValueKobo: number; chargedKobo: number; checkoutFeeId: string }
): Promise<string> {
  const [row] = await tx
    .insert(deliveries)
    .values({
      buyerId: input.buyerId,
      sellerId: input.sellerId,
      dropoffArea: input.dropoff.area,
      dropoffDirections: input.dropoff.directions || null,
      dropoffLat: input.dropoff.lat,
      dropoffLng: input.dropoff.lng,
      dropoffPhone: input.dropoff.phone,
      itemType: input.itemType.toLowerCase().slice(0, 40) || "parcel",
      itemValueKobo: input.itemValueKobo,
      chargedKobo: input.chargedKobo,
      checkoutFeeId: input.checkoutFeeId,
      quotedAt: new Date(),
    })
    .returning({ id: deliveries.id });
  return row.id;
}

/* ----------------------------------------------------------------- booking */

async function linkedOrders(deliveryId: string) {
  return db.select().from(transactions).where(eq(transactions.deliveryId, deliveryId)).orderBy(desc(transactions.deliveryBaseKobo), asc(transactions.createdAt));
}

async function loadDelivery(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [d] = await db.select().from(deliveries).where(eq(deliveries.id, id));
  return d ?? null;
}

export type BookResult = { ok: true; message: string } | { ok: false; error: string };

/**
 * The seller is ready: get a fresh quote and book the rider (paid from CampusCycle's Chowdeck wallet).
 * First booking: from "awaiting_seller". Re-booking after a failed pickup: from "failed" (before pickup).
 * The re-booking's cost comes off the seller's payout only when the seller is at fault (a rider came and the
 * seller wasn't ready); when Chowdeck found no rider, it's free and CampusCycle pays.
 */
export async function bookRider(deliveryId: string, sellerId: string, pickup: Pickup): Promise<BookResult> {
  const d = await loadDelivery(deliveryId);
  if (!d || d.sellerId !== sellerId) return { ok: false, error: "Delivery not found." };
  const rebook = d.status === "failed" && !d.pickedUpAt;
  if (d.status !== "awaiting_seller" && !rebook) return { ok: false, error: d.status === "booking" ? "A rider is already being booked." : "A rider has already been booked for this order." };

  const sellerPhone = toChowdeckPhone(pickup.phone);
  const buyerPhone = toChowdeckPhone(d.dropoffPhone);
  if (!sellerPhone) return { ok: false, error: "Enter a valid phone number the rider can call you on." };
  if (!buyerPhone) return { ok: false, error: "The buyer's phone number isn't valid. Message them in chat, or contact CampusCycle support." };
  if (pickup.area.trim().length < 3 && (pickup.lat == null || pickup.lng == null)) return { ok: false, error: "Enter the street or area the rider should come to." };

  const orders = await linkedOrders(d.id);
  const open = orders.filter((o) => o.status === "paid");
  if (open.length === 0) return { ok: false, error: "This order is no longer waiting for delivery." };
  const [buyer] = d.buyerId ? await db.select({ name: user.name }).from(user).where(eq(user.id, d.buyerId)) : [];

  // Claim the delivery so a double tap can't book two riders.
  const attempt = d.attempt + 1;
  const reference = deliveryReference(d.id, attempt);
  const claimed = await db
    .update(deliveries)
    .set({
      status: "booking",
      attempt,
      reference,
      pickupArea: pickup.area,
      pickupDirections: pickup.directions || null,
      pickupLat: pickup.lat,
      pickupLng: pickup.lng,
      pickupPhone: sellerPhone,
    })
    .where(and(eq(deliveries.id, d.id), eq(deliveries.status, d.status)))
    .returning({ id: deliveries.id });
  if (claimed.length === 0) return { ok: false, error: "A rider is already being booked." };
  const undo = () => db.update(deliveries).set({ status: d.status, attempt: d.attempt, reference: d.reference }).where(eq(deliveries.id, d.id));

  let created: Awaited<ReturnType<typeof createDelivery>> | null = null;
  let costKobo = 0;
  let feeId = "";
  const pin = d.pin ?? randomInt(1000, 10000);
  try {
    const quote = await quoteRider(pickup, { area: d.dropoffArea, lat: d.dropoffLat, lng: d.dropoffLng }, d.itemValueKobo, "seller");
    if (!quote.ok) {
      await undo();
      return { ok: false, error: quote.error };
    }
    // Outside rider hours Chowdeck refuses every booking: say so before touching the wallet.
    const hours = riderHoursCheck(quote.hours);
    if (!hours.open) {
      await undo();
      return { ok: false, error: hours.message };
    }
    const balance = await getWalletBalance();
    if (balance < quote.riderKobo) {
      await undo();
      console.error("Chowdeck wallet too low to book", { balance, needed: quote.riderKobo, deliveryId: d.id });
      pushAdminsLater({ title: "Chowdeck wallet too low to book a rider", body: `Balance ${formatKobo(balance)}, needed ${formatKobo(quote.riderKobo)}. A seller is waiting.`, link: "/admin/deliveries" });
      after(() => topUpIfLow("booking blocked: balance too low"));
      return { ok: false, error: "We couldn't book a rider right now. CampusCycle has been alerted. Try again in a few minutes." };
    }
    feeId = quote.feeId;
    costKobo = quote.riderKobo;
    try {
      created = await createDelivery({
        feeId,
        reference,
        itemType: d.itemType,
        source: { name: pickup.name, phone: sellerPhone },
        destination: { name: buyer?.name ?? "CampusCycle buyer", phone: buyerPhone },
        pin,
        itemValueKobo: d.itemValueKobo,
        deliveryNote: [d.dropoffDirections && `Drop-off: ${d.dropoffDirections}`, pickup.directions && `Pickup: ${pickup.directions}`, "CampusCycle order. Collect the PIN from the buyer on delivery."].filter(Boolean).join(". "),
        packageNote: `${open.length} item${open.length === 1 ? "" : "s"} from CampusCycle`,
      });
    } catch (error) {
      // A retry after a timeout: Chowdeck already has this reference, so fetch what it made.
      if (error instanceof ChowdeckError && isDuplicateReference(error.message)) {
        const existing = await getDelivery(reference).catch(() => {
          throw error;
        });
        created = { id: existing.id, status: existing.status, tracking_url: existing.tracking_url, delivery_price: existing.delivery_price, total_price: existing.total_price };
      } else throw error;
    }
  } catch (error) {
    await undo();
    console.error("Chowdeck booking failed", d.id, error);
    if (error instanceof ChowdeckError && isClosedForOrders(error.message)) return { ok: false, error: "Chowdeck isn't taking bookings right now (riders work set hours, usually 8am to 9pm). Try again later." };
    if (error instanceof ChowdeckError && isDuplicateTrip(error.message)) return { ok: false, error: "Chowdeck already has a delivery on the way between these same addresses and phone numbers. Request this rider again once that one is delivered." };
    return { ok: false, error: error instanceof ChowdeckError ? `Chowdeck couldn't book a rider: ${error.message}` : "Booking failed. Try again." };
  }

  // What the wallet paid: total_price (rider + safety fee). delivery_price leaves out the safety fee.
  const charged = created?.total_price && created.total_price > 0 ? created.total_price : costKobo;
  const status: DeliveryStatus = mapChowdeckStatus(created?.status) ?? "requested";
  let penalty = 0;
  await db.transaction(async (tx) => {
    if (rebook && sellerPaysRebook(d)) penalty = await chargeSellerPenalty(tx, open, charged);
    await tx
      .update(deliveries)
      .set({
        // A webhook may already have moved it on while we were booking: never move it back.
        status: sql`CASE WHEN ${deliveries.status} = 'booking' THEN ${status === "failed" ? "requested" : status}::delivery_status ELSE ${deliveries.status} END`,
        feeId,
        chowdeckId: created?.id != null ? String(created.id) : null,
        trackingUrl: created?.tracking_url ?? null,
        pin,
        chowdeckStatus: created?.status ?? null,
        costKobo: sql`${deliveries.costKobo} + ${charged}`,
        sellerPenaltyKobo: sql`${deliveries.sellerPenaltyKobo} + ${penalty}`,
        requestedAt: new Date(),
        failedAt: null,
        statusNote: null,
        adminAlertedAt: null,
        lastSyncedAt: new Date(),
      })
      .where(eq(deliveries.id, d.id));
    if (d.buyerId)
      await notify(tx, d.buyerId, {
        type: "system",
        title: rebook ? "A new Chowdeck rider is booked" : "A Chowdeck rider is booked for your order",
        body: "Track it from your orders. Your delivery PIN is on the order: give it to the rider only once you have the item.",
        link: ORDERS_LINK,
      });
    await notify(tx, sellerId, {
      type: "system",
      title: "Rider booked",
      body: penalty > 0 ? `Have the item ready. ${formatKobo(penalty)} for this re-booking comes off your payout.` : "Have the item ready: the rider is on the way to your pickup address.",
      link: `${ORDERS_LINK}?tab=selling`,
    });
  });
  // Save the pickup area to the seller's profile the first time, so next time it's filled in.
  await db.update(profiles).set({ deliveryArea: pickup.area }).where(and(eq(profiles.userId, sellerId), isNull(profiles.deliveryArea)));

  after(async () => {
    if (!created?.tracking_url) await syncDelivery(d.id).catch((e) => console.error("Chowdeck sync after booking failed", e));
    await topUpIfLow("after booking");
  });
  return { ok: true, message: penalty > 0 ? `New rider booked. ${formatKobo(penalty)} comes off your payout.` : rebook ? "New rider booked, free of charge. Have the item ready for pickup." : "Rider booked! Have the item ready for pickup." };
}

/** Take a re-booking cost from the seller's payouts on this delivery (never below zero; anything left over CampusCycle covers). */
async function chargeSellerPenalty(tx: Tx, orders: (typeof transactions.$inferSelect)[], amountKobo: number) {
  let left = amountKobo;
  for (const o of orders) {
    if (left <= 0) break;
    const take = Math.min(left, o.sellerPayoutKobo);
    if (take <= 0) continue;
    await tx
      .update(transactions)
      .set({ sellerPayoutKobo: sql`${transactions.sellerPayoutKobo} - ${take}`, penaltyKobo: sql`${transactions.penaltyKobo} + ${take}` })
      .where(and(eq(transactions.id, o.id), eq(transactions.status, "paid")));
    left -= take;
  }
  return amountKobo - left;
}

/* ---------------------------------------------------------- status changes */

/** Move a delivery forward and do what each step means (notify, start the release clock, record a fault). */
export async function applyDeliveryStatus(
  deliveryId: string,
  next: DeliveryStatus,
  info: { chowdeckStatus?: string | null; trackingUrl?: string | null; note?: string | null; riderAssigned?: boolean } = {}
) {
  return db.transaction(async (tx) => {
    const locked = await tx.execute<{ id: string }>(sql`SELECT id FROM deliveries WHERE id = ${deliveryId} FOR UPDATE`);
    if (locked.length === 0) return false;
    const [d] = await tx.select().from(deliveries).where(eq(deliveries.id, deliveryId));
    const now = new Date();
    const base = { lastSyncedAt: now, ...(info.trackingUrl && !d.trackingUrl ? { trackingUrl: info.trackingUrl } : {}), ...(info.chowdeckStatus ? { chowdeckStatus: info.chowdeckStatus } : {}) };

    // Terminal states never change; anything older than what we know is ignored.
    const ended = d.status === "delivered" || d.status === "cancelled" || d.status === "awaiting_seller";
    // From "failed" only a late "delivered" counts (the rider got there after all).
    const stale = d.status === "failed" ? next !== "delivered" : statusRank(next) <= statusRank(d.status) && next !== "failed";
    if (ended || stale || next === "awaiting_seller" || next === "booking" || next === "cancelled") {
      await tx.update(deliveries).set(base).where(eq(deliveries.id, d.id));
      return false;
    }

    const orders = await tx.select().from(transactions).where(and(eq(transactions.deliveryId, d.id), inArray(transactions.status, ["paid", "disputed"])));
    const sellerLink = `${ORDERS_LINK}?tab=selling`;
    const patch: Partial<typeof deliveries.$inferInsert> = { ...base, status: next };

    if (next === "awaiting_pickup" && d.sellerId) {
      await notify(tx, d.sellerId, { type: "system", title: "Your Chowdeck rider is on the way", body: "Have the item packed and ready at your pickup address.", link: sellerLink });
    }
    if (next === "in_transit" || next === "arrived" || next === "delivered") {
      if (!d.pickedUpAt) {
        patch.pickedUpAt = now;
        // The package has left the seller: same meaning as the old "I've sent the package out".
        await tx.update(transactions).set({ sellerMarkedDeliveredAt: now }).where(and(eq(transactions.deliveryId, d.id), isNull(transactions.sellerMarkedDeliveredAt)));
      }
    }
    if (next === "in_transit") {
      if (d.buyerId) await notify(tx, d.buyerId, { type: "system", title: "Your item is on its way", body: "The rider has picked it up. Keep your delivery PIN ready.", link: ORDERS_LINK });
      if (d.sellerId) await notify(tx, d.sellerId, { type: "system", title: "The rider has your item", body: "You'll be paid after it's delivered.", link: sellerLink });
    }
    if (next === "arrived" && d.buyerId) {
      await notify(tx, d.buyerId, { type: "system", title: "Your rider has arrived", body: "Check the item, then give the rider your delivery PIN.", link: ORDERS_LINK });
    }
    if (next === "delivered") {
      patch.deliveredAt = now;
      const releaseAt = new Date(now.getTime() + RELEASE_AFTER_DELIVERY_HOURS * 3_600_000);
      await tx.update(transactions).set({ autoReleaseAt: releaseAt }).where(and(eq(transactions.deliveryId, d.id), eq(transactions.status, "paid")));
      if (d.buyerId)
        await notify(tx, d.buyerId, {
          type: "system",
          title: "Delivered!",
          body: `If something's wrong with the item, report it before ${formatDate(releaseAt)} at ${releaseAt.toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" })}. Otherwise the seller is paid then.`,
          link: ORDERS_LINK,
        });
      if (d.sellerId)
        await notify(tx, d.sellerId, {
          type: "system",
          title: "Delivered to the buyer",
          body: `You'll be paid ${RELEASE_AFTER_DELIVERY_HOURS} hours from now unless the buyer reports a problem (sooner if they confirm).`,
          link: sellerLink,
        });
    }
    if (next === "failed") {
      const pickedUp = Boolean(d.pickedUpAt || patch.pickedUpAt);
      patch.failedAt = now;
      patch.statusNote = info.note?.slice(0, 500) ?? null;
      if (orders.length > 0) {
        // A rider accepted if Chowdeck's timeline says so, the rider was already heading to the seller, or an ORDER_ASSIGNED webhook came earlier.
        const riderAssigned = pickedUp || info.riderAssigned === true || d.status === "awaiting_pickup" || (await riderAssignedEarlier(tx, d.reference));
        const fault = defaultFault(pickedUp, riderAssigned);
        if (fault) await recordFault(tx, d, fault, info.note ?? "Chowdeck reported the delivery as failed or cancelled.");
        else if (!d.fault) await tx.update(deliveries).set({ faultNote: "Chowdeck found no rider (rejected before any rider accepted). Nobody's fault." }).where(eq(deliveries.id, d.id));
        if (pickedUp) {
          if (d.buyerId)
            await notify(tx, d.buyerId, {
              type: "system",
              title: "The rider couldn't reach you",
              body: `Pay for a redelivery from your order within ${REDELIVERY_WINDOW_HOURS} hours, or CampusCycle will step in (the delivery fee isn't refunded).`,
              link: ORDERS_LINK,
            });
          if (d.sellerId) await notify(tx, d.sellerId, { type: "system", title: "Delivery failed at the buyer's end", body: "The buyer has been asked to pay for a redelivery. Your payment stays held.", link: sellerLink });
        } else if (!fault) {
          if (d.sellerId)
            await notify(tx, d.sellerId, {
              type: "system",
              title: "Chowdeck couldn't find a rider",
              body: "Request a rider again. It's free and doesn't count against you.",
              link: sellerLink,
            });
          if (d.buyerId) await notify(tx, d.buyerId, { type: "system", title: "Your delivery is delayed", body: "Chowdeck couldn't find a rider yet. The seller can book again; your money stays held.", link: ORDERS_LINK });
        } else {
          if (d.sellerId)
            await notify(tx, d.sellerId, {
              type: "system",
              title: "The rider couldn't collect the item",
              body: "Book another rider (the cost comes off your payout) or cancel the order. This counts as a delivery strike.",
              link: sellerLink,
            });
          if (d.buyerId) await notify(tx, d.buyerId, { type: "system", title: "Your delivery is delayed", body: "The rider couldn't collect your item from the seller. They can book another rider; your money stays held.", link: ORDERS_LINK });
        }
      }
    }
    await tx.update(deliveries).set(patch).where(eq(deliveries.id, d.id));
    return true;
  });
}

/** Did Chowdeck tell us (by webhook) that a rider accepted this booking? */
async function riderAssignedEarlier(tx: Tx, reference: string | null): Promise<boolean> {
  if (!reference) return false;
  const [row] = await tx
    .select({ id: deliveryEvents.id })
    .from(deliveryEvents)
    .where(and(eq(deliveryEvents.reference, reference), inArray(deliveryEvents.category, ["ORDER_ASSIGNED", "ORDER_AWAITING_PICKUP"])))
    .limit(1);
  return Boolean(row);
}

/** Mark who caused a failure (a strike), and alert admins when someone reaches the strike limit. */
async function recordFault(tx: Tx, d: DeliveryRow, fault: Fault, note: string) {
  await tx.update(deliveries).set({ fault, faultNote: note.slice(0, 500), faultAt: new Date() }).where(eq(deliveries.id, d.id));
  const who = fault === "seller" ? d.sellerId : fault === "buyer" ? d.buyerId : null;
  if (!who) return;
  const since = new Date(Date.now() - STRIKE_WINDOW_DAYS * 86_400_000);
  const col = fault === "seller" ? deliveries.sellerId : deliveries.buyerId;
  const [row] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(deliveries)
    .where(and(eq(col, who), eq(deliveries.fault, fault), gte(deliveries.faultAt, since)));
  const strikes = row?.n ?? 0; // includes this delivery (updated above, same transaction)
  if (strikes >= STRIKE_ALERT_AT) {
    const [u] = await tx.select({ name: user.name }).from(user).where(eq(user.id, who));
    pushAdminsLater({ title: `${u?.name ?? "A user"} has ${strikes} delivery strikes`, body: `As ${fault}, in the last ${STRIKE_WINDOW_DAYS} days. Review on the Deliveries page.`, link: "/admin/deliveries?tab=strikes" });
  }
}

/** Ask Chowdeck for the current state (backup for missed webhooks). */
export async function syncDelivery(deliveryId: string) {
  const d = await loadDelivery(deliveryId);
  if (!d?.reference || !ACTIVE_STATUSES.includes(d.status)) return false;
  try {
    const live = await getDelivery(d.reference);
    const next = mapChowdeckStatus(live.status);
    const lastStep = live.timeline?.at(-1)?.description ?? null;
    if (live.status) {
      await db
        .insert(deliveryEvents)
        .values({ deliveryId: d.id, source: "sync", reference: d.reference, status: live.status, dedupeKey: `sync:${d.reference}:${live.status}`, payload: live, processedAt: new Date() })
        .onConflictDoNothing();
    }
    if (!next) {
      console.warn("Unknown Chowdeck status", live.status, d.reference);
      await db.update(deliveries).set({ lastSyncedAt: new Date(), chowdeckStatus: live.status ?? null }).where(eq(deliveries.id, d.id));
      return false;
    }
    return applyDeliveryStatus(d.id, next, { chowdeckStatus: live.status, trackingUrl: live.tracking_url, note: lastStep, riderAssigned: riderAcceptedIn(live.timeline) });
  } catch (error) {
    console.error("Chowdeck sync failed", d.reference, error);
    await db.update(deliveries).set({ lastSyncedAt: new Date() }).where(eq(deliveries.id, d.id));
    return false;
  }
}

/** Refresh deliveries Chowdeck hasn't told us about for a while (all, or one user's). */
export async function syncActiveDeliveries(opts: { userId?: string; limit?: number; staleMinutes?: number } = {}) {
  const staleBefore = new Date(Date.now() - (opts.staleMinutes ?? 10) * 60_000);
  const rows = await db
    .select({ id: deliveries.id })
    .from(deliveries)
    .where(
      and(
        inArray(deliveries.status, ACTIVE_STATUSES),
        isNotNull(deliveries.reference),
        or(isNull(deliveries.lastSyncedAt), lt(deliveries.lastSyncedAt, staleBefore)),
        opts.userId ? or(eq(deliveries.buyerId, opts.userId), eq(deliveries.sellerId, opts.userId)) : undefined
      )
    )
    .orderBy(asc(deliveries.lastSyncedAt))
    .limit(opts.limit ?? 25);
  await Promise.all(rows.map((r) => syncDelivery(r.id)));
  return rows.length;
}

/* ------------------------------------------------------------ cancellation */

/**
 * Cancel the booked rider at Chowdeck (only possible before pickup). Chowdeck refunds our wallet.
 * Returns false with a reason when Chowdeck refuses (e.g. the rider already has the item).
 */
export async function cancelRiderAtChowdeck(d: DeliveryRow, reason: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!d.reference || !["requested", "awaiting_pickup", "booking"].includes(d.status)) return { ok: true };
  try {
    const res = await cancelDelivery(d.reference, reason);
    // Chowdeck sends refund_amount null and refunds the full total_price (checked in the sandbox wallet history).
    const refund = typeof res.refund_amount === "number" && res.refund_amount > 0 ? res.refund_amount : typeof res.total_price === "number" && res.total_price > 0 ? res.total_price : 0;
    await db.update(deliveries).set({ refundedKobo: sql`${deliveries.refundedKobo} + ${refund}`, chowdeckStatus: res.status ?? "cancelled" }).where(eq(deliveries.id, d.id));
    return { ok: true };
  } catch (error) {
    console.error("Chowdeck cancel failed", d.reference, error);
    // Maybe the rider already picked it up: refresh so the screen shows the truth.
    await syncDelivery(d.id).catch(() => undefined);
    // Right after booking, Chowdeck is still auto-confirming it for a few seconds and refuses to cancel.
    if (error instanceof ChowdeckError && /already accepting/i.test(error.message)) return { ok: false, error: "Chowdeck is still confirming the booking. Try cancelling again in a minute." };
    return { ok: false, error: error instanceof ChowdeckError ? `Chowdeck couldn't cancel the rider: ${error.message}` : "Couldn't cancel the rider. Try again." };
  }
}

/** End a delivery for good (after its orders were refunded). */
export async function closeDelivery(deliveryId: string, fault: Fault | null, note: string) {
  await db.transaction(async (tx) => {
    const [d] = await tx.select().from(deliveries).where(eq(deliveries.id, deliveryId));
    if (!d || d.status === "cancelled" || d.status === "delivered") return;
    await tx.update(deliveries).set({ status: "cancelled", cancelledAt: new Date(), statusNote: note.slice(0, 500) }).where(eq(deliveries.id, d.id));
    if (fault && !d.fault) await recordFault(tx, d, fault, note);
  });
}

/**
 * Seller cancels a delivery order. Before a rider is booked only this order is refunded.
 * With a rider booked, the rider is cancelled at Chowdeck and every order on that delivery is refunded
 * (one rider carries them all). After pickup, cancelling isn't possible.
 */
export async function sellerCancelDeliveryOrder(order: typeof transactions.$inferSelect): Promise<BookResult> {
  if (!order.deliveryId) return { ok: false, error: "Delivery not found." };
  const d = await loadDelivery(order.deliveryId);
  if (!d) return { ok: false, error: "Delivery not found." };
  if (d.pickedUpAt || ["in_transit", "arrived", "delivered"].includes(d.status)) return { ok: false, error: "The rider already has the item, so it can't be cancelled now. If there's a problem, contact CampusCycle support." };
  if (d.status === "booking") return { ok: false, error: "A rider is being booked right now. Try again in a moment." };

  const booked = d.status === "requested" || d.status === "awaiting_pickup";
  if (booked) {
    const cancelled = await cancelRiderAtChowdeck(d, "Seller cancelled the order");
    if (!cancelled.ok) return cancelled;
    const orders = await linkedOrders(d.id);
    for (const o of orders) if (o.status === "paid" || o.status === "disputed") await refundOrder(o.id, "seller");
    await closeDelivery(d.id, "seller", "Seller cancelled after a rider was booked.");
    return { ok: true, message: orders.length > 1 ? `Rider cancelled and the buyer refunded for all ${orders.length} items.` : "Rider cancelled and the buyer refunded." };
  }

  // No rider on the way: refund just this order; close the delivery when nothing is left on it.
  const done = await refundOrder(order.id, "seller");
  if (!done) return { ok: false, error: "Already settled." };
  const remaining = (await linkedOrders(d.id)).filter((o) => o.status === "paid" || o.status === "disputed");
  if (remaining.length === 0) await closeDelivery(d.id, null, "Seller cancelled before booking a rider.");
  return { ok: true, message: "Order cancelled and the buyer refunded." };
}

/* -------------------------------------------------------------- redelivery */

/** Fee to try again after the rider couldn't reach the buyer (the rider already has the item). */
export async function redeliveryQuote(d: DeliveryRow): Promise<{ ok: true; amountKobo: number; feeId: string } | { ok: false; error: string }> {
  if (d.status !== "failed" || !d.pickedUpAt || !d.reference) return { ok: false, error: "A redelivery isn't needed for this order." };
  try {
    const q = await getRedeliveryFee(d.reference);
    if (!Number.isInteger(q.amountKobo) || q.amountKobo <= 0) return { ok: false, error: "Chowdeck returned an invalid price." };
    return { ok: true, amountKobo: q.amountKobo, feeId: String(q.feeId) };
  } catch (error) {
    if (error instanceof ChowdeckError) return { ok: false, error: /not eligible/i.test(error.message) ? "Chowdeck can't redeliver this one. CampusCycle support will sort it out." : `Chowdeck: ${error.message}` };
    throw error;
  }
}

/** Buyer pays for a redelivery from their wallet (the price they were shown), then we ask Chowdeck to try again. */
export async function buyerRedeliver(deliveryId: string, buyerId: string, expectedKobo: number): Promise<BookResult & { amountKobo?: number }> {
  const d = await loadDelivery(deliveryId);
  if (!d || d.buyerId !== buyerId) return { ok: false, error: "Delivery not found." };
  const quote = await redeliveryQuote(d);
  if (!quote.ok) return quote;
  if (quote.amountKobo !== expectedKobo) return { ok: false, error: `The redelivery price changed to ${formatKobo(quote.amountKobo)}. Check it and try again.`, amountKobo: quote.amountKobo };
  const [order] = await linkedOrders(d.id);

  const claimed = await db.update(deliveries).set({ status: "booking" }).where(and(eq(deliveries.id, d.id), eq(deliveries.status, "failed"))).returning({ id: deliveries.id });
  if (claimed.length === 0) return { ok: false, error: "A redelivery is already being arranged." };
  try {
    await db.transaction((tx) => moveMoney(tx, { userId: buyerId, amountKobo: -quote.amountKobo, type: "delivery", description: "Chowdeck redelivery fee", transactionId: order?.id }));
  } catch (error) {
    await db.update(deliveries).set({ status: "failed" }).where(eq(deliveries.id, d.id));
    if (error instanceof InsufficientFundsError) return { ok: false, error: `Top up your wallet: the redelivery costs ${formatKobo(quote.amountKobo)}.` };
    throw error;
  }
  try {
    await requestRedelivery(d.reference!, quote.feeId);
  } catch (error) {
    // Chowdeck said no: give the buyer their money back.
    await db.transaction(async (tx) => {
      await moveMoney(tx, { userId: buyerId, amountKobo: quote.amountKobo, type: "refund", description: "Redelivery fee returned (Chowdeck couldn't book it)", transactionId: order?.id });
      await tx.update(deliveries).set({ status: "failed" }).where(eq(deliveries.id, d.id));
    });
    console.error("Chowdeck redelivery failed", d.reference, error);
    return { ok: false, error: error instanceof ChowdeckError ? `Chowdeck couldn't arrange the redelivery: ${error.message}. Your money was returned.` : "Redelivery failed. Your money was returned." };
  }
  await db.transaction(async (tx) => {
    await tx
      .update(deliveries)
      .set({ status: "in_transit", costKobo: sql`${deliveries.costKobo} + ${quote.amountKobo}`, buyerPaidKobo: sql`${deliveries.buyerPaidKobo} + ${quote.amountKobo}`, failedAt: null, adminAlertedAt: null, statusNote: null, lastSyncedAt: new Date() })
      .where(eq(deliveries.id, d.id));
    if (d.sellerId) await notify(tx, d.sellerId, { type: "system", title: "The buyer paid for a redelivery", body: "The rider will try again.", link: `${ORDERS_LINK}?tab=selling` });
  });
  after(() => topUpIfLow("after redelivery"));
  return { ok: true, message: "Redelivery booked. The rider will try again." };
}

/* ------------------------------------------------------- admin and sweeps */

/** Admin changes who was at fault. A seller penalty is given back when the seller turns out not to be at fault. */
export async function setFault(deliveryId: string, fault: Fault | null, note: string) {
  return db.transaction(async (tx) => {
    const [d] = await tx.select().from(deliveries).where(eq(deliveries.id, deliveryId));
    if (!d) return false;
    if (fault !== "seller" && d.sellerPenaltyKobo > 0) {
      const orders = await tx.select().from(transactions).where(eq(transactions.deliveryId, d.id));
      for (const o of orders) {
        if (o.penaltyKobo <= 0) continue;
        if (o.status === "paid" || o.status === "disputed") {
          await tx.update(transactions).set({ sellerPayoutKobo: sql`${transactions.sellerPayoutKobo} + ${o.penaltyKobo}`, penaltyKobo: 0 }).where(eq(transactions.id, o.id));
        } else if (o.status === "completed" && o.sellerId) {
          await moveMoney(tx, { userId: o.sellerId, amountKobo: o.penaltyKobo, type: "adjustment", description: "Delivery penalty returned (not your fault)", transactionId: o.id });
        }
      }
      await tx.update(deliveries).set({ sellerPenaltyKobo: 0 }).where(eq(deliveries.id, d.id));
    }
    await tx.update(deliveries).set({ fault, faultNote: note.slice(0, 500), faultAt: fault ? (d.faultAt ?? new Date()) : null }).where(eq(deliveries.id, d.id));
    return true;
  });
}

/**
 * Housekeeping, run by the cron job (every ~15 min) and when order pages are opened:
 * refresh quiet deliveries, cancel orders whose seller never asked for a rider, flag failed
 * deliveries nobody acted on, release payments that are due, and top up the Chowdeck wallet.
 */
export async function sweepDeliveries() {
  const report = { synced: 0, autoCancelled: 0, flagged: 0, released: 0 };
  report.synced = await syncActiveDeliveries({ limit: 40 });

  const deadline = new Date(Date.now() - SELLER_REQUEST_DEADLINE_DAYS * 86_400_000);
  const stale = await db.select().from(deliveries).where(and(eq(deliveries.status, "awaiting_seller"), lt(deliveries.createdAt, deadline))).limit(25);
  for (const d of stale) {
    // One bad delivery must not stop the rest of the sweep (payouts, top-ups).
    try {
      const orders = await linkedOrders(d.id);
      for (const o of orders) if (o.status === "paid") await refundOrder(o.id, "auto", `The seller didn't request a rider within ${SELLER_REQUEST_DEADLINE_DAYS} days.`);
      await closeDelivery(d.id, "seller", `Seller didn't request a rider within ${SELLER_REQUEST_DEADLINE_DAYS} days.`);
      report.autoCancelled++;
    } catch (error) {
      console.error("Auto-cancel failed", d.id, error);
    }
  }

  const windowEnd = new Date(Date.now() - REDELIVERY_WINDOW_HOURS * 3_600_000);
  const ignored = await db
    .update(deliveries)
    .set({ adminAlertedAt: new Date() })
    .where(and(eq(deliveries.status, "failed"), isNull(deliveries.adminAlertedAt), lt(deliveries.failedAt, windowEnd)))
    .returning({ id: deliveries.id });
  report.flagged = ignored.length;
  if (ignored.length > 0) pushAdminsLater({ title: `${ignored.length} failed deliver${ignored.length === 1 ? "y needs" : "ies need"} a decision`, body: "Open Deliveries → Needs attention.", link: "/admin/deliveries" });

  report.released = await releaseDueOrders();
  await topUpIfLow("scheduled check").catch((e) => console.error("Chowdeck top-up check failed", e));
  return report;
}

/* ----------------------------------------------------------------- webhook */

type WebhookBody = { category?: string; event?: string; description?: string; payload?: Record<string, unknown>; data?: Record<string, unknown> } & Record<string, unknown>;

/** Pull reference / id / status out of a webhook, whatever envelope Chowdeck used. */
export function readWebhook(body: WebhookBody) {
  const inner = (body.payload ?? body.data ?? body) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : null);
  return {
    category: str(body.category ?? body.event),
    reference: str(inner.reference ?? inner.order_reference ?? inner.delivery_reference),
    chowdeckId: str(inner.id),
    status: str(inner.status),
    trackingUrl: str(inner.tracking_url),
    riderAssigned: riderAcceptedIn(inner.timeline),
  };
}

/** Store a signed webhook once (retries hit the unique dedupe key). Returns the event id, or null for a duplicate. */
export async function storeWebhookEvent(body: WebhookBody): Promise<string | null> {
  const w = readWebhook(body);
  const key = `webhook:${w.reference ?? w.chowdeckId ?? "?"}:${w.status ?? ""}:${w.category ?? ""}`;
  const [row] = await db
    .insert(deliveryEvents)
    .values({ source: "webhook", category: w.category, reference: w.reference, status: w.status, dedupeKey: key, payload: body })
    .onConflictDoNothing()
    .returning({ id: deliveryEvents.id });
  return row?.id ?? null;
}

/** Apply a stored webhook to its delivery. Failures stay recorded on the event; the cron sync fixes the delivery later. */
export async function processWebhookEvent(eventId: string) {
  const [ev] = await db.select().from(deliveryEvents).where(eq(deliveryEvents.id, eventId));
  if (!ev || ev.processedAt) return;
  try {
    const w = readWebhook(ev.payload as WebhookBody);
    const byRef = deliveryIdFromReference(w.reference);
    const [d] = await db
      .select()
      .from(deliveries)
      .where(byRef ? eq(deliveries.id, byRef) : w.chowdeckId ? eq(deliveries.chowdeckId, w.chowdeckId) : sql`false`);
    if (!d) throw new Error(`No delivery for reference ${w.reference ?? "?"} / id ${w.chowdeckId ?? "?"}`);
    // Events about an older booking of the same delivery (before a re-booking) are kept but not applied.
    const current = (w.reference && w.reference === d.reference) || (w.chowdeckId && w.chowdeckId === d.chowdeckId);
    const next = mapChowdeckStatus(w.status, w.category);
    if (!current) throw new Error(`Event is for an older booking (current ${d.reference})`);
    if (!next) throw new Error(`Unknown status "${w.status}" / event "${w.category}"`);
    await applyDeliveryStatus(d.id, next, { chowdeckStatus: w.status ?? w.category, trackingUrl: w.trackingUrl, riderAssigned: w.riderAssigned });
    await db.update(deliveryEvents).set({ deliveryId: d.id, processedAt: new Date(), error: null }).where(eq(deliveryEvents.id, ev.id));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Chowdeck webhook not applied", ev.id, message);
    await db.update(deliveryEvents).set({ error: message.slice(0, 500) }).where(eq(deliveryEvents.id, ev.id));
  }
}
