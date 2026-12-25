"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bike, ExternalLink, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LocationButton, type Coords } from "@/components/checkout/delivery-picker";
import { PinDialog } from "@/components/shared/pin-dialog";
import { redeliverAction, redeliveryQuoteAction, requestRiderAction } from "@/features/delivery/actions";
import { formatKobo } from "@/lib/money";
import { cn } from "@/lib/utils";

const input = "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15";

export type PanelDelivery = {
  id: string;
  status: "awaiting_seller" | "booking" | "requested" | "awaiting_pickup" | "in_transit" | "arrived" | "delivered" | "failed" | "cancelled";
  trackingUrl: string | null;
  /** Only ever set for the buyer. */
  pin: number | null;
  dropoffArea: string | null;
  dropoffDirections: string | null;
  pickedUp: boolean;
  /** A failed pickup was the seller's fault, so a re-booking comes off their payout. */
  sellerPaysRebook: boolean;
  /** Seller must request a rider before this. */
  requestBy: string | null;
  releaseAt: string | null;
  note: string | null;
};

const STEPS = ["Paid", "Rider booked", "Picked up", "Delivered"];
function stepOf(s: PanelDelivery["status"], pickedUp: boolean) {
  if (s === "delivered") return 4;
  if (s === "in_transit" || s === "arrived" || pickedUp) return 3;
  if (s === "requested" || s === "awaiting_pickup" || s === "booking") return 2;
  return 1;
}

function statusText(d: PanelDelivery, role: "buyer" | "seller") {
  const buyer = role === "buyer";
  switch (d.status) {
    case "awaiting_seller":
      return buyer ? "Waiting for the seller to get your item ready. A rider is booked as soon as they are." : `Tap "Request a rider" when the item is packed and ready${d.requestBy ? ` (by ${d.requestBy}, or the order is cancelled and refunded)` : ""}.`;
    case "booking":
      return "Booking a Chowdeck rider…";
    case "requested":
      return buyer ? "Rider booked. Chowdeck is assigning a rider." : "Rider booked. Chowdeck is assigning a rider: have the item ready.";
    case "awaiting_pickup":
      return buyer ? "A rider is heading to the seller to collect your item." : "Your rider is on the way to collect the item.";
    case "in_transit":
      return buyer ? "Your item is on its way. Keep your PIN ready." : "The rider has the item and is delivering it.";
    case "arrived":
      return buyer ? "The rider has arrived. Check the item, then give them your PIN." : "The rider has arrived at the buyer.";
    case "delivered":
      return buyer
        ? `Delivered. Something wrong with it? Report a problem${d.releaseAt ? ` before ${d.releaseAt}` : ""}, or the seller is paid then.`
        : `Delivered. You'll be paid${d.releaseAt ? ` on ${d.releaseAt}` : ""} unless the buyer reports a problem (sooner if they confirm).`;
    case "failed":
      return d.pickedUp
        ? buyer
          ? "The rider couldn't reach you. Pay for a redelivery to get it, or CampusCycle will step in (the delivery fee isn't refunded)."
          : "The rider couldn't reach the buyer. They've been asked to pay for a redelivery; your payment stays held."
        : !d.sellerPaysRebook
          ? buyer
            ? "Chowdeck couldn't find a rider yet. The seller can book again; your money stays held."
            : "Chowdeck couldn't find a rider. Book again: it's free and doesn't count against you."
          : buyer
            ? "The rider couldn't collect the item from the seller. They can book another rider; your money stays held."
            : "The rider couldn't collect the item. Book another rider (the cost comes off your payout) or cancel the order.";
    case "cancelled":
      return "This delivery was cancelled.";
  }
}

export function DeliveryPanel({
  delivery: d,
  role,
  savedPickup,
  hasPin,
}: {
  delivery: PanelDelivery;
  role: "buyer" | "seller";
  savedPickup?: { area: string; directions: string; phone: string; coords: Coords };
  hasPin?: boolean;
}) {
  const step = stepOf(d.status, d.pickedUp);
  const failed = d.status === "failed";
  return (
    <div className="mt-3 rounded-lg border border-border p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold">
        <Bike className="size-3.5 text-primary" /> Chowdeck delivery
        {d.dropoffArea && <span className="font-normal text-muted-foreground">to {d.dropoffArea}</span>}
      </p>
      {d.status !== "cancelled" && (
        <ol className="mt-2.5 grid grid-cols-4 gap-1.5 text-[0.6875rem]" aria-label="Delivery progress">
          {STEPS.map((label, i) => (
            <li key={label} className="space-y-1">
              <span className={cn("block h-1.5 rounded-full", failed && i === step ? "bg-destructive" : i < step ? "bg-primary" : "bg-muted")} />
              <span className={cn(i < step ? "text-foreground" : "text-muted-foreground")}>{label}</span>
            </li>
          ))}
        </ol>
      )}
      <p className={cn("mt-2 text-xs", failed ? "font-medium text-destructive" : "text-muted-foreground")}>{statusText(d, role)}</p>
      {d.note && failed && <p className="mt-1 text-xs text-muted-foreground">Chowdeck said: {d.note}</p>}
      {role === "seller" && d.dropoffDirections && d.status !== "delivered" && d.status !== "cancelled" && <p className="mt-1 text-xs text-muted-foreground">Buyer&apos;s directions: {d.dropoffDirections}</p>}

      {role === "buyer" && d.pin && !["delivered", "cancelled"].includes(d.status) && (
        <p className="mt-2.5 flex items-center gap-2 rounded-lg bg-brand-tint px-3 py-2 text-sm">
          <KeyRound className="size-4 shrink-0 text-primary" />
          <span>
            Delivery PIN <span className="ml-1 font-mono text-base font-semibold tracking-[0.2em]">{d.pin}</span>
            <span className="block text-xs text-muted-foreground">Give it to the rider only once you have the item and it looks right.</span>
          </span>
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap gap-2">
        {d.trackingUrl && !["delivered", "cancelled"].includes(d.status) && (
          <Button size="sm" variant="outline" asChild>
            <a href={d.trackingUrl} target="_blank" rel="noopener noreferrer">
              Track the rider <ExternalLink data-icon="inline-end" />
            </a>
          </Button>
        )}
        {role === "seller" && savedPickup && (d.status === "awaiting_seller" || (failed && !d.pickedUp)) && <RequestRider deliveryId={d.id} rebook={failed} paid={failed && d.sellerPaysRebook} saved={savedPickup} />}
        {role === "buyer" && failed && d.pickedUp && <Redeliver deliveryId={d.id} hasPin={Boolean(hasPin)} />}
      </div>
    </div>
  );
}

/** Seller: confirm where the rider should collect from (editable for this order), then book. */
function RequestRider({ deliveryId, rebook, paid, saved }: { deliveryId: string; rebook: boolean; paid: boolean; saved: { area: string; directions: string; phone: string; coords: Coords } }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [area, setArea] = useState(saved.area);
  const [directions, setDirections] = useState(saved.directions);
  const [phone, setPhone] = useState(saved.phone);
  const [coords, setCoords] = useState<Coords>(saved.coords);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function book() {
    setError("");
    start(async () => {
      const res = await requestRiderAction({ deliveryId, area: area.trim(), directions, phone, lat: coords?.lat ?? null, lng: coords?.lng ?? null });
      if (res.ok) {
        toast.success(res.message ?? "Rider booked");
        setOpen(false);
        router.refresh();
      } else setError(res.error);
    });
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Bike data-icon="inline-start" /> {rebook ? "Book another rider" : "Request a rider"}
      </Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{rebook ? "Book another rider?" : "Is the item packed and ready?"}</DialogTitle>
            <DialogDescription>
              {paid
                ? "The last rider couldn't collect it. The new rider's cost comes off your payout, so only book when you're there with the item."
                : rebook
                ? "Chowdeck couldn't find a rider last time. Booking again is free; CampusCycle pays."
                : "A Chowdeck rider will come to this address straight away. CampusCycle pays for the rider. Change the pickup address if you're not at your usual place."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Pickup street or area</span>
              <input value={area} onChange={(e) => setArea(e.target.value)} maxLength={150} placeholder="e.g. Iba Road, Ojo" className={input} />
            </label>
            <LocationButton coords={coords} onCoords={setCoords} />
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Directions for the rider</span>
              <textarea value={directions} onChange={(e) => setDirections(e.target.value)} rows={2} maxLength={300} placeholder="Hostel, room and a landmark" className={`${input} h-auto py-2.5`} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Your phone (the rider calls this)</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" className={input} />
            </label>
            {error && <p className="rounded-lg bg-destructive/8 px-3 py-2 text-xs text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Not yet
            </Button>
            <Button onClick={book} disabled={pending || (area.trim().length < 3 && !coords)}>
              {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
              {paid ? "Book and pay from payout" : rebook ? "Book again" : "Yes, book the rider"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Buyer: pay (from the wallet, with PIN) for the rider to try again. */
function Redeliver({ deliveryId, hasPin }: { deliveryId: string; hasPin: boolean }) {
  const router = useRouter();
  const [amount, setAmount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function getPrice() {
    start(async () => {
      const res = await redeliveryQuoteAction(deliveryId);
      if (!res.ok) return void toast.error(res.error);
      setAmount(res.amountKobo);
      setOpen(true);
    });
  }

  return (
    <>
      <Button size="sm" onClick={getPrice} disabled={pending}>
        {pending ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Bike data-icon="inline-start" />} Pay for a redelivery
      </Button>
      <PinDialog
        open={open}
        onOpenChange={setOpen}
        hasPin={hasPin}
        title={`Redelivery: ${amount ? formatKobo(amount) : ""}`}
        description="Paid from your wallet. The rider will bring the item again: make sure you can be reached on your phone."
        confirmLabel="Pay and redeliver"
        onSubmit={async (pin) => {
          if (amount === null) return { ok: false, error: "Get the price first." };
          const res = await redeliverAction(deliveryId, amount, pin);
          if (!res.ok) {
            if (res.amountKobo) setAmount(res.amountKobo);
            return res;
          }
          setOpen(false);
          toast.success(res.message ?? "Redelivery booked");
          router.refresh();
          return res;
        }}
      />
    </>
  );
}
