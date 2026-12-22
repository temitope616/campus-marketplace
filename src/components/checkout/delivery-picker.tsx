"use client";

import { useState } from "react";
import Link from "next/link";
import { Bike, Handshake, Loader2, LocateFixed, X } from "lucide-react";
import { cn } from "@/lib/utils";

const input = "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15";

export type DeliveryChoice = "meetup" | "chowdeck";
export type Coords = { lat: number; lng: number; accuracy?: number } | null;
export type QuoteState = { state: "idle" } | { state: "loading" } | { state: "ready"; label: string } | { state: "error"; message: string };

/**
 * "Meet on campus" or "Chowdeck delivery": the buyer decides. Delivery needs a street or area
 * Chowdeck can find on a map (hostel names alone can't be found), directions for the rider, and
 * a phone number. "Use my current location" is optional and pins the exact spot.
 */
export function DeliveryPicker({
  delivery,
  onDelivery,
  area,
  onArea,
  address,
  onAddress,
  phone,
  onPhone,
  coords,
  onCoords,
  quote,
  note,
}: {
  delivery: DeliveryChoice;
  onDelivery: (d: DeliveryChoice) => void;
  area: string;
  onArea: (v: string) => void;
  address: string;
  onAddress: (v: string) => void;
  phone: string;
  onPhone: (v: string) => void;
  coords: Coords;
  onCoords: (c: Coords) => void;
  quote: QuoteState;
  note?: string;
}) {
  const priceText = quote.state === "ready" ? quote.label : quote.state === "loading" ? "checking price…" : "price shown after you add your area";
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-card">
      <h2 className="font-sans text-base font-semibold tracking-normal">How do you want to get it?</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">You decide: meet the seller or have it delivered.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Choice active={delivery === "meetup"} onClick={() => onDelivery("meetup")} icon={Handshake} title="Meet on Ojo campus" body="Free. Agree a public spot in chat." />
        <Choice active={delivery === "chowdeck"} onClick={() => onDelivery("chowdeck")} icon={Bike} title="Chowdeck delivery" body={`A rider brings it to you · ${priceText}`} />
      </div>
      {delivery === "chowdeck" && (
        <div className="mt-4 space-y-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Street or area</span>
            <input value={area} onChange={(e) => onArea(e.target.value)} maxLength={150} placeholder="e.g. Iba Road, Ojo" aria-describedby="area-hint" className={input} />
            <span id="area-hint" className="block text-xs text-muted-foreground">
              What the rider&apos;s map looks for. Use a street, junction or area name; hostel names alone can&apos;t be found.
            </span>
          </label>
          <LocationButton coords={coords} onCoords={onCoords} />
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Directions for the rider</span>
            <textarea value={address} onChange={(e) => onAddress(e.target.value)} rows={2} maxLength={300} placeholder="Hostel, room and a landmark, e.g. Unity Hostel, Room 12, blue gate opposite the LASU main gate" className={`${input} h-auto py-2.5`} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Phone for the rider</span>
            <input value={phone} onChange={(e) => onPhone(e.target.value)} inputMode="tel" placeholder="e.g. 0803 123 4567" className={input} />
          </label>
          {quote.state === "error" && <p className="rounded-lg bg-destructive/8 px-3 py-2 text-xs text-destructive">{quote.message}</p>}
          {quote.state === "loading" && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" /> Getting the delivery price from Chowdeck…
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {note ?? "CampusCycle books the Chowdeck rider when the seller has the item ready. You'll get a tracking link and a delivery PIN: give the PIN to the rider only once you have the item."}{" "}
            <Link href="/dashboard/settings#address" className="font-medium text-primary underline-offset-2 hover:underline">
              Change your saved address
            </Link>
            .
          </p>
        </div>
      )}
    </section>
  );
}

/** Optional GPS pin. Phones are usually accurate to a few metres outdoors, less indoors, so it's an extra, not a replacement for the address. */
export function LocationButton({ coords, onCoords }: { coords: Coords; onCoords: (c: Coords) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function locate() {
    if (!("geolocation" in navigator)) return setError("Your browser can't share your location.");
    setBusy(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        onCoords({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)), accuracy: Math.round(pos.coords.accuracy) });
      },
      (err) => {
        setBusy(false);
        setError(err.code === err.PERMISSION_DENIED ? "Location permission was blocked. Allow it in your browser, or just type the street or area." : "Couldn't get your location. Type the street or area instead.");
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 }
    );
  }
  return (
    <div>
      {coords ? (
        <p className="flex items-center justify-between gap-2 rounded-lg border border-primary/40 bg-brand-tint/60 px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5">
            <LocateFixed className="size-3.5 text-primary" /> Exact location pinned{coords.accuracy ? ` (within about ${coords.accuracy} m)` : ""}. The rider goes to this pin.
            {coords.accuracy && coords.accuracy > 150 ? " That's not very precise: try again outdoors." : ""}
          </span>
          <button type="button" onClick={() => onCoords(null)} className="rounded p-1 text-muted-foreground hover:bg-muted" aria-label="Remove pinned location">
            <X className="size-3.5" />
          </button>
        </p>
      ) : (
        <button type="button" onClick={locate} disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input px-3 text-xs font-medium hover:bg-muted disabled:opacity-60">
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <LocateFixed className="size-3.5" />} Use my current location (optional)
        </button>
      )}
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

function Choice({ active, onClick, icon: Icon, title, body }: { active: boolean; onClick: () => void; icon: React.ComponentType<{ className?: string }>; title: string; body: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("flex items-start gap-3 rounded-lg border p-3 text-left transition-colors", active ? "border-primary bg-brand-tint/60" : "border-border hover:bg-muted")}
    >
      <Icon className="mt-0.5 size-5 text-primary" />
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{body}</span>
      </span>
    </button>
  );
}

export function SummaryRow({ label, value, bold, muted }: { label: string; value: string; bold?: boolean; muted?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", muted && "text-muted-foreground", bold && "text-base font-semibold")}>
      <dt>{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  );
}
