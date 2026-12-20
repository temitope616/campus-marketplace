"use client";

import Link from "next/link";
import { Bike, Handshake } from "lucide-react";
import { cn } from "@/lib/utils";

const input = "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15";

export type DeliveryChoice = "meetup" | "chowdeck";

/** "Meet on campus" or "Chowdeck delivery" — the buyer decides. Delivery uses the saved address (editable per order). */
export function DeliveryPicker({
  delivery,
  onDelivery,
  address,
  onAddress,
  phone,
  onPhone,
  savedAddress,
  deliveryLabel,
  note,
}: {
  delivery: DeliveryChoice;
  onDelivery: (d: DeliveryChoice) => void;
  address: string;
  onAddress: (v: string) => void;
  phone: string;
  onPhone: (v: string) => void;
  savedAddress: string;
  deliveryLabel: string;
  note?: string;
}) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-card">
      <h2 className="font-sans text-base font-semibold tracking-normal">How do you want to get it?</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">You decide: meet the seller or have it delivered.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Choice active={delivery === "meetup"} onClick={() => onDelivery("meetup")} icon={Handshake} title="Meet on Ojo campus" body="Free. Agree a public spot in chat." />
        <Choice active={delivery === "chowdeck"} onClick={() => onDelivery("chowdeck")} icon={Bike} title="Chowdeck delivery" body={`Rider brings it to your address · ${deliveryLabel}`} />
      </div>
      {delivery === "chowdeck" && (
        <div className="mt-4 space-y-3">
          <p className="text-xs font-medium text-muted-foreground">{savedAddress ? "Delivering to your saved address (edit for this order if needed):" : "Add a delivery address:"}</p>
          <textarea value={address} onChange={(e) => onAddress(e.target.value)} rows={2} maxLength={300} placeholder="Delivery address (hostel, room, landmark)" aria-label="Delivery address" className={`${input} h-auto py-2.5`} />
          <p className="text-xs text-muted-foreground">
            Moved?{" "}
            <Link href="/dashboard/settings#address" className="font-medium text-primary underline-offset-2 hover:underline">
              Update your address in Settings
            </Link>
            .
          </p>
          <input value={phone} onChange={(e) => onPhone(e.target.value)} inputMode="tel" placeholder="Phone number for the rider" aria-label="Phone for rider" className={input} />
          <p className="text-xs text-muted-foreground">{note ?? "The seller books the Chowdeck rider and is reimbursed from the delivery fee when you confirm receipt."}</p>
        </div>
      )}
    </section>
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
