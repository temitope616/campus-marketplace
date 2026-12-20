"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bike, Handshake, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createOrderAction } from "@/features/orders/actions";
import { computeOrderFees, type FeeSettings } from "@/lib/fees";
import { formatKobo, formatNaira } from "@/lib/money";
import { cn } from "@/lib/utils";

const input = "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15";

export function CheckoutForm({
  product,
  offerId,
  savedAddress,
  savedPhone,
  balanceKobo,
  fees,
  autoReleaseDays,
}: {
  product: { id: string; title: string; priceNaira: number; listPrice: number; chowdeck: boolean };
  offerId: string;
  savedAddress: string;
  savedPhone: string;
  balanceKobo: number;
  fees: FeeSettings;
  autoReleaseDays: number;
}) {
  const router = useRouter();
  const [delivery, setDelivery] = useState<"meetup" | "chowdeck">("meetup");
  // Delivery goes to the address saved on the buyer's profile automatically (editable for this order).
  const [address, setAddress] = useState(savedAddress);
  const [phone, setPhone] = useState(savedPhone);
  const [pending, start] = useTransition();

  const breakdown = computeOrderFees(product.priceNaira * 100, delivery === "chowdeck", fees);
  const shortBy = Math.max(0, breakdown.totalKobo - balanceKobo);

  function pay() {
    start(async () => {
      const res = await createOrderAction({ productId: product.id, delivery, address, phone, offerId });
      if (res.ok) {
        toast.success(res.message ?? "Paid");
        router.push("/dashboard/orders?tab=buying&paid=1");
      } else toast.error(res.error);
    });
  }

  const step = shortBy > 0 ? 1 : 2; // 1 = top up needed, 2 = ready to pay
  return (
    <div className="space-y-5">
      {/* Checkout progress: Choose → Pay → Confirm receipt (money released). */}
      <ol aria-label="Checkout steps" className="grid grid-cols-3 gap-2 text-[0.6875rem] font-medium sm:text-xs">
        {["Choose delivery", shortBy > 0 ? "Top up & pay" : "Pay securely", "Confirm you got it"].map((label, i) => (
          <li key={label} className="space-y-1.5">
            <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
              {i < step && <span className="cc-progress-fill block h-full rounded-full bg-primary" style={{ animationDelay: `${i * 0.25 + 0.15}s` }} />}
            </span>
            <span className={cn(i < step ? "text-foreground" : "text-muted-foreground")}>
              {i + 1}. {label}
            </span>
          </li>
        ))}
      </ol>

      <section className="rounded-xl border border-border bg-card p-5 shadow-card">
        <p className="text-sm text-muted-foreground">You&apos;re buying</p>
        <p className="mt-1 font-semibold">{product.title}</p>
        <p className="mt-1 text-lg font-semibold tabular">
          {formatNaira(product.priceNaira)}
          {product.priceNaira !== product.listPrice && <span className="ml-2 text-sm font-normal text-muted-foreground line-through">{formatNaira(product.listPrice)}</span>}
        </p>
        {product.priceNaira !== product.listPrice && <p className="text-xs text-primary">Your accepted offer price</p>}
      </section>

      <section className="rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="font-sans text-base font-semibold tracking-normal">How do you want to get it?</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">You decide: meet the seller or have it delivered.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Choice active={delivery === "meetup"} onClick={() => setDelivery("meetup")} icon={Handshake} title="Meet on Ojo campus" body="Free. Agree a public spot in chat." />
          <Choice
            active={delivery === "chowdeck"}
            onClick={() => setDelivery("chowdeck")}
            icon={Bike}
            title="Chowdeck delivery"
            body={`Rider brings it to your address · ${formatKobo(computeOrderFees(product.priceNaira * 100, true, fees).deliveryBaseKobo + computeOrderFees(product.priceNaira * 100, true, fees).deliveryEarningKobo)}`}
          />
        </div>
        {delivery === "chowdeck" && (
          <div className="mt-4 space-y-3">
            <p className="text-xs font-medium text-muted-foreground">{savedAddress ? "Delivering to your saved address (edit for this order if needed):" : "Add a delivery address:"}</p>
            <textarea value={address} onChange={(e) => setAddress(e.target.value)} rows={2} maxLength={300} placeholder="Delivery address (hostel, room, landmark)" aria-label="Delivery address" className={`${input} h-auto py-2.5`} />
            <p className="text-xs text-muted-foreground">
              Moved? <Link href="/dashboard/settings#address" className="font-medium text-primary underline-offset-2 hover:underline">Update your address in Settings</Link>.
            </p>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Phone number for the rider" aria-label="Phone for rider" className={input} />
            <p className="text-xs text-muted-foreground">The seller books the Chowdeck rider and is reimbursed from the delivery fee when you confirm receipt.</p>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="font-sans text-base font-semibold tracking-normal">Summary</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <Row label="Item" value={formatKobo(breakdown.itemKobo)} />
          {delivery === "chowdeck" && <Row label="Delivery" value={formatKobo(breakdown.deliveryBaseKobo + breakdown.deliveryEarningKobo)} />}
          <div className="border-t border-border pt-2">
            <Row label="Total" value={formatKobo(breakdown.totalKobo)} bold />
          </div>
          <Row label="Wallet balance" value={formatKobo(balanceKobo)} muted />
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">No service fee for buyers — the seller pays CampusCycle&apos;s commission from their side.</p>
      </section>

      <p className="flex items-start gap-2 rounded-lg bg-brand-tint px-3.5 py-3 text-sm text-accent-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        The seller only gets paid after you confirm you received the item. If something&apos;s wrong, report it and we&apos;ll hold the money. Payment is released automatically after {autoReleaseDays} days if you don&apos;t respond.
      </p>

      {shortBy > 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">You need {formatKobo(shortBy)} more in your wallet. Top up a little extra, since Paystack&apos;s fee is deducted from top-ups.</p>
          <Button asChild className="h-12 w-full">
            <Link href="/dashboard/wallet">Top up wallet</Link>
          </Button>
        </div>
      ) : (
        <Button className="h-12 w-full text-base" onClick={pay} disabled={pending}>
          {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
          Pay {formatKobo(breakdown.totalKobo)} from wallet
        </Button>
      )}
    </div>
  );
}

function Choice({ active, onClick, icon: Icon, title, body, disabled }: { active: boolean; onClick: () => void; icon: React.ComponentType<{ className?: string }>; title: string; body: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn("flex items-start gap-3 rounded-lg border p-3 text-left transition-colors disabled:opacity-50", active ? "border-primary bg-brand-tint/60" : "border-border hover:bg-muted")}
    >
      <Icon className="mt-0.5 size-5 text-primary" />
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{body}</span>
      </span>
    </button>
  );
}

function Row({ label, value, bold, muted }: { label: string; value: string; bold?: boolean; muted?: boolean }) {
  return (
    <div className={cn("flex justify-between", muted && "text-muted-foreground", bold && "text-base font-semibold")}>
      <dt>{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  );
}
