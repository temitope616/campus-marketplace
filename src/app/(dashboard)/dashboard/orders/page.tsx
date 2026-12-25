import { Celebrate } from "@/components/fx/celebrate";
import type { Metadata } from "next";
import Link from "next/link";
import { Bike, Handshake, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-header";
import { FormAlert } from "@/components/forms/form-controls";
import { EmptyState } from "@/components/shared/empty-state";
import { TimeAgo } from "@/components/shared/time-ago";
import { ListingImage } from "@/components/listings/listing-image";
import { getUserOrders } from "@/features/orders/queries";
import { releaseDueOrders } from "@/features/orders/service";
import { syncActiveDeliveries } from "@/features/delivery/service";
import { SELLER_REQUEST_DEADLINE_DAYS, sellerCanCancel, sellerPaysRebook } from "@/lib/delivery-rules";
import { hasPin } from "@/lib/pin";
import { formatDate } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { OrderActions } from "./order-actions";
import { DeliveryPanel, type PanelDelivery } from "./delivery-panel";

export const metadata: Metadata = { title: "Orders" };

const statusLabel: Record<string, { text: string; style: string }> = {
  paid: { text: "Payment held", style: "bg-warning-tint text-warning" },
  disputed: { text: "Under review", style: "bg-destructive/10 text-destructive" },
  completed: { text: "Completed", style: "bg-brand-tint text-accent-foreground" },
  refunded: { text: "Refunded", style: "bg-muted text-muted-foreground" },
  cancelled: { text: "Cancelled", style: "bg-muted text-muted-foreground" },
  initiated: { text: "Started", style: "bg-muted text-muted-foreground" },
};

export default async function OrdersPage({ searchParams }: PageProps<"/dashboard/orders">) {
  const user = await requireUser("/dashboard/orders");
  // Backup for missed Chowdeck webhooks: refresh this user's quiet deliveries, then settle anything due.
  await syncActiveDeliveries({ userId: user.id, limit: 3 }).catch((e) => console.error("Delivery refresh failed", e));
  await releaseDueOrders(user.id); // settle any orders whose auto-release date has passed
  const [params, orders, pinSet] = await Promise.all([searchParams, getUserOrders(user.id), hasPin(user.id)]);
  const savedPickup = {
    area: user.profile.deliveryArea ?? "",
    directions: user.profile.address ?? "",
    phone: user.profile.whatsappNumber ?? user.profile.phone ?? "",
    coords: user.profile.addressLat != null && user.profile.addressLng != null ? { lat: user.profile.addressLat, lng: user.profile.addressLng } : null,
  };
  const when = (d: Date) => `${formatDate(d)}, ${d.toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" })}`;
  const tab = params.tab === "selling" ? "selling" : "buying";
  const list = orders.filter((o) => (tab === "buying" ? o.buyerId === user.id : o.sellerId === user.id));

  return (
    <>
      <PageHeader title="Orders" description="Items bought and sold with secure payment." />
      {params.paid && <Celebrate />}
      {params.paid && <FormAlert className="mb-4" state={{ status: "success", message: "Payment successful! The money is held safely. Confirm here once you receive the item." }} />}

      <nav className="mb-4 flex gap-1.5" aria-label="Order type">
        {(["buying", "selling"] as const).map((t) => (
          <Link
            key={t}
            href={`/dashboard/orders?tab=${t}`}
            aria-current={tab === t ? "page" : undefined}
            className={cn("inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium capitalize", tab === t ? "border-primary bg-brand-tint text-accent-foreground" : "border-border hover:bg-muted")}
          >
            {t}
          </Link>
        ))}
      </nav>

      {list.length === 0 ? (
        <EmptyState
          icon={Package}
          title={tab === "buying" ? "No purchases yet" : "No sales yet"}
          description={tab === "buying" ? "When you pay for an item securely, it appears here until you confirm you received it." : "When a buyer pays for your item, you'll manage the order here."}
          action={
            <Button asChild>
              <Link href={tab === "buying" ? "/marketplace" : "/sell"}>{tab === "buying" ? "Browse items" : "List an item"}</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {list.map((o) => {
            const isBuyer = o.buyerId === user.id;
            const sent = Boolean(o.sellerMarkedDeliveredAt);
            const relay = o.deliveryMethod === "chowdeck_relay" && o.delivery?.id ? o.delivery : null;
            const panel: PanelDelivery | null = relay
              ? {
                  id: relay.id!,
                  status: relay.status!,
                  trackingUrl: relay.trackingUrl,
                  pin: isBuyer ? relay.pin : null, // the PIN never reaches the seller's browser
                  dropoffArea: relay.dropoffArea,
                  dropoffDirections: isBuyer ? null : relay.dropoffDirections,
                  pickedUp: Boolean(relay.pickedUpAt),
                  sellerPaysRebook: sellerPaysRebook({ fault: relay.fault, faultAt: relay.faultAt, failedAt: relay.failedAt }),
                  requestBy: relay.createdAt ? when(new Date(new Date(relay.createdAt).getTime() + SELLER_REQUEST_DEADLINE_DAYS * 86_400_000)) : null,
                  releaseAt: o.autoReleaseAt ? when(o.autoReleaseAt) : null,
                  note: relay.statusNote,
                }
              : null;
            const relayLabel: Record<string, string> = isBuyer
              ? { awaiting_seller: "Waiting for seller", booking: "Booking rider", requested: "Rider booked", awaiting_pickup: "Rider heading to seller", in_transit: "On its way", arrived: "Rider has arrived", delivered: "Delivered", failed: "Delivery problem", cancelled: "Delivery cancelled" }
              : { awaiting_seller: "Request a rider", booking: "Booking rider", requested: "Rider booked", awaiting_pickup: "Rider coming to you", in_transit: "Rider has it", arrived: "At the buyer", delivered: "Delivered · paying soon", failed: "Delivery problem", cancelled: "Delivery cancelled" };
            const s =
              o.status === "paid" && panel
                ? { text: relayLabel[panel.status], style: panel.status === "failed" ? "bg-destructive/10 text-destructive" : panel.status === "awaiting_seller" && !isBuyer ? "bg-warning-tint text-warning" : "bg-brand-tint text-accent-foreground" }
                : o.status === "paid"
                ? sent
                  ? { text: isBuyer ? "On its way" : "Sent · awaiting buyer", style: "bg-brand-tint text-accent-foreground" }
                  : { text: isBuyer ? "Waiting for seller" : "Send the package", style: "bg-warning-tint text-warning" }
                : (statusLabel[o.status] ?? statusLabel.initiated);
            return (
              <li key={o.id} className="rounded-xl border border-border bg-card p-4 shadow-card">
                <div className="flex gap-3">
                  <Link href={o.productId ? `/listings/${o.productId}` : "#"} className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                    <ListingImage publicId={o.productImage} alt="" sizes="64px" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-medium">
                        {o.quantity > 1 && <span className="mr-1 text-primary tabular">{o.quantity} ×</span>}
                        {o.productTitle ?? "Deleted listing"}
                      </p>
                      <span className={cn("shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold", s.style)}>{s.text}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {isBuyer ? `From ${o.sellerName}` : `To ${o.buyerName}`} · <TimeAgo date={o.createdAt} />
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      {o.deliveryMethod === "meetup" ? <Handshake className="size-3.5" /> : <Bike className="size-3.5" />}
                      {o.deliveryMethod === "meetup" ? "Meet on campus" : "Chowdeck delivery"}
                    </p>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-muted/60 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-muted-foreground">{isBuyer ? "You paid" : "Buyer paid"}</dt>
                    <dd className="font-semibold tabular">{formatKobo(o.amountKobo)}</dd>
                  </div>
                  {!isBuyer && (
                    <>
                      <div>
                        <dt className="text-muted-foreground">CampusCycle commission (paid by you, the seller)</dt>
                        <dd className="font-semibold tabular">−{formatKobo(o.commissionKobo)}</dd>
                      </div>
                      {o.penaltyKobo > 0 && (
                        <div>
                          <dt className="text-muted-foreground">Rider re-booking (paid by you)</dt>
                          <dd className="font-semibold tabular">−{formatKobo(o.penaltyKobo)}</dd>
                        </div>
                      )}
                      <div>
                        <dt className="text-muted-foreground">You receive</dt>
                        <dd className="font-semibold text-primary tabular">{formatKobo(o.sellerPayoutKobo)}</dd>
                      </div>
                    </>
                  )}
                  {o.status === "paid" && o.autoReleaseAt && (
                    <div>
                      <dt className="text-muted-foreground">Auto-release</dt>
                      <dd className="font-semibold">{formatDate(o.autoReleaseAt)}</dd>
                    </div>
                  )}
                </dl>

                {o.status === "paid" && panel && <DeliveryPanel delivery={panel} role={isBuyer ? "buyer" : "seller"} savedPickup={isBuyer ? undefined : savedPickup} hasPin={pinSet} />}
                {!isBuyer && o.deliveryMethod === "chowdeck" && o.status === "paid" && (
                  <p className="mt-3 rounded-lg border border-border px-3 py-2 text-xs">
                    <span className="font-medium">Deliver to:</span> {o.deliveryAddress} · {o.deliveryPhone}
                    <br />
                    <span className="text-muted-foreground">Book a Chowdeck rider in the Chowdeck app. Delivery cost ({formatKobo(o.deliveryBaseKobo)}) is included in your payout.</span>
                  </p>
                )}
                {o.disputeReason && <p className="mt-3 rounded-lg bg-destructive/8 px-3 py-2 text-xs text-destructive">Problem reported: {o.disputeReason}</p>}
                {o.resolutionNote && <p className="mt-2 text-xs text-muted-foreground">CampusCycle note: {o.resolutionNote}</p>}
                {o.status === "paid" && isBuyer && !panel && (
                  <p className={cn("mt-3 text-xs font-medium", sent ? "text-primary" : "text-muted-foreground")}>
                    {sent
                      ? "The seller has sent your package out. Once you have it and it's as described, tap “I've received it” to release payment."
                      : "Your money is held safely. You'll be able to confirm receipt once the seller marks the package as sent."}
                  </p>
                )}
                {o.status === "paid" && !isBuyer && !panel && (
                  <p className="mt-3 text-xs font-medium text-muted-foreground">
                    {sent
                      ? "Waiting for the buyer to confirm they received it. You're paid as soon as they do."
                      : "Hand the item over (or give it to the Chowdeck rider), then tap “I've sent the package out”."}
                  </p>
                )}

                {o.status === "paid" && (
                  <OrderActions
                    orderId={o.id}
                    role={isBuyer ? "buyer" : "seller"}
                    delivered={panel ? panel.status === "delivered" : Boolean(o.sellerMarkedDeliveredAt)}
                    manualSend={!panel}
                    canCancel={panel ? sellerCanCancel(panel.status, panel.pickedUp) : true}
                    cancelNote={
                      panel && (panel.status === "requested" || panel.status === "awaiting_pickup")
                        ? "The booked rider is cancelled and the buyer gets a full refund for every item on this delivery. Cancelling after booking a rider counts as a delivery strike."
                        : undefined
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
