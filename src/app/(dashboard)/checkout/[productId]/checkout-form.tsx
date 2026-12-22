"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DeliveryPicker, SummaryRow as Row, type Coords, type QuoteState } from "@/components/checkout/delivery-picker";
import { PinDialog } from "@/components/shared/pin-dialog";
import { quoteDeliveryAction } from "@/features/delivery/actions";
import { createOrderAction } from "@/features/orders/actions";
import { computeOrderFees, type FeeSettings } from "@/lib/fees";
import { formatKobo, formatNaira } from "@/lib/money";
import { cn } from "@/lib/utils";

export function CheckoutForm({
  product,
  initialQuantity,
  hasPin,
  offerId,
  savedAddress,
  savedArea,
  savedCoords,
  savedPhone,
  balanceKobo,
  fees,
}: {
  product: { id: string; title: string; priceNaira: number; listPrice: number; chowdeck: boolean; stock: number };
  initialQuantity: number;
  hasPin: boolean;
  offerId: string;
  savedAddress: string;
  savedArea: string;
  savedCoords: Coords;
  savedPhone: string;
  balanceKobo: number;
  fees: FeeSettings;
}) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(initialQuantity);
  const [delivery, setDelivery] = useState<"meetup" | "chowdeck">("meetup");
  // Delivery details come from the buyer's profile automatically (editable for this order).
  const [area, setArea] = useState(savedArea);
  const [address, setAddress] = useState(savedAddress);
  const [phone, setPhone] = useState(savedPhone);
  const [coords, setCoords] = useState<Coords>(savedCoords);
  const [askPin, setAskPin] = useState(false);
  // Live Chowdeck price for the rider, kept with the details it was quoted for.
  const [quoted, setQuoted] = useState<{ key: string; riderKobo: number | null; error: string } | null>(null);

  const itemKobo = product.priceNaira * 100 * quantity;
  const delivered = delivery === "chowdeck";
  const canQuote = area.trim().length >= 3 || coords !== null;
  // A quote only counts for the exact details it was asked for; anything else is still loading.
  const quoteKey = delivered && canQuote ? JSON.stringify([area.trim(), coords?.lat ?? null, coords?.lng ?? null, quantity]) : null;
  const current = quoteKey !== null && quoted?.key === quoteKey ? quoted : null;
  const quoting = quoteKey !== null && current === null;
  const riderKobo = current?.riderKobo ?? null;
  const quoteError = current?.error ?? "";
  const breakdown = computeOrderFees(itemKobo, delivered ? (riderKobo ?? 0) : 0, fees);
  const deliveryTotal = breakdown.deliveryBaseKobo + breakdown.deliveryEarningKobo;
  const shortBy = Math.max(0, breakdown.totalKobo - balanceKobo);
  const setQty = (n: number) => setQuantity(Math.min(Math.max(1, n), product.stock));
  const quote: QuoteState = quoting ? { state: "loading" } : quoteError ? { state: "error", message: quoteError } : riderKobo !== null ? { state: "ready", label: formatKobo(deliveryTotal) } : { state: "idle" };
  const readyToPay = !delivered || (riderKobo !== null && !quoting && !quoteError);

  // Ask Chowdeck for the price shortly after the buyer stops typing.
  useEffect(() => {
    if (quoteKey === null) return;
    let live = true;
    const timer = setTimeout(async () => {
      const res = await quoteDeliveryAction({ productId: product.id, quantity, offerId, area: area.trim(), lat: coords?.lat ?? null, lng: coords?.lng ?? null });
      if (!live) return;
      setQuoted(res.ok ? { key: quoteKey, riderKobo: res.riderKobo, error: "" } : { key: quoteKey, riderKobo: null, error: res.error });
    }, 700);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [quoteKey, area, coords, quantity, product.id, offerId]);

  const step = shortBy > 0 ? 1 : 2; // 1 = top up needed, 2 = ready to pay
  return (
    <div className="space-y-5">
      {/* Checkout progress: Choose → Pay → Confirm receipt (money released). */}
      <ol aria-label="Checkout steps" className="grid grid-cols-3 gap-2 text-[0.6875rem] font-medium sm:text-xs">
        {["Choose delivery", shortBy > 0 ? "Top up & pay" : "Pay with PIN", "Confirm you got it"].map((label, i) => (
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
          {product.stock > 1 && <span className="ml-1 text-sm font-normal text-muted-foreground">each</span>}
          {product.priceNaira !== product.listPrice && <span className="ml-2 text-sm font-normal text-muted-foreground line-through">{formatNaira(product.listPrice)}</span>}
        </p>
        {product.priceNaira !== product.listPrice && <p className="text-xs text-primary">Your accepted offer price</p>}
        {product.stock > 1 && (
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4">
            <div>
              <p className="text-sm font-medium">Quantity</p>
              <p className="text-xs text-muted-foreground">{product.stock} available</p>
            </div>
            <div className="flex items-center gap-1">
              <Button type="button" size="icon" variant="outline" className="size-9" aria-label="Fewer" onClick={() => setQty(quantity - 1)} disabled={quantity <= 1}>
                <Minus />
              </Button>
              <span className="w-10 text-center text-sm font-semibold tabular" aria-live="polite">
                {quantity}
              </span>
              <Button type="button" size="icon" variant="outline" className="size-9" aria-label="More" onClick={() => setQty(quantity + 1)} disabled={quantity >= product.stock}>
                <Plus />
              </Button>
            </div>
          </div>
        )}
      </section>

      <DeliveryPicker
        delivery={delivery}
        onDelivery={setDelivery}
        area={area}
        onArea={setArea}
        address={address}
        onAddress={setAddress}
        phone={phone}
        onPhone={setPhone}
        coords={coords}
        onCoords={setCoords}
        quote={quote}
      />

      <section className="rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="font-sans text-base font-semibold tracking-normal">Summary</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <Row label={quantity > 1 ? `Item (${quantity} × ${formatNaira(product.priceNaira)})` : "Item"} value={formatKobo(breakdown.itemKobo)} />
          {delivered && <Row label="Chowdeck delivery" value={riderKobo === null ? "—" : formatKobo(deliveryTotal)} />}
          <div className="border-t border-border pt-2">
            <Row label="Total" value={formatKobo(breakdown.totalKobo)} bold />
          </div>
          <Row label="Wallet balance" value={formatKobo(balanceKobo)} muted />
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">No service fee for buyers — the seller pays CampusCycle&apos;s commission from their side.</p>
      </section>

      <p className="flex items-start gap-2 rounded-lg bg-brand-tint px-3.5 py-3 text-sm text-accent-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        {delivered
          ? "The seller only gets paid after the rider delivers the item to you (you give the rider your PIN). If something's wrong with it, report it within 24 hours and we'll hold the money."
          : "The seller only gets paid after they hand the item over and you confirm you received it. If something's wrong, report it and we'll hold the money."}
      </p>

      {shortBy > 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">You need {formatKobo(shortBy)} more in your wallet. Top up a little extra, since Paystack&apos;s fee is deducted from top-ups.</p>
          <Button asChild className="h-12 w-full">
            <Link href="/dashboard/wallet">Top up wallet</Link>
          </Button>
        </div>
      ) : (
        <Button className="h-12 w-full text-base" onClick={() => setAskPin(true)} disabled={!readyToPay}>
          {readyToPay ? `Pay ${formatKobo(breakdown.totalKobo)} from wallet` : quoting ? "Getting delivery price…" : "Add your delivery area to see the price"}
        </Button>
      )}

      <PinDialog
        open={askPin}
        onOpenChange={setAskPin}
        hasPin={hasPin}
        title={`Pay ${formatKobo(breakdown.totalKobo)}`}
        description="Enter your 4-digit transaction PIN to pay from your wallet. The money is held safely until you confirm you received the item."
        confirmLabel="Pay now"
        onSubmit={async (pin) => {
          const res = await createOrderAction({ productId: product.id, quantity, delivery, area: area.trim(), address, phone, lat: coords?.lat ?? null, lng: coords?.lng ?? null, riderKobo: riderKobo ?? undefined, offerId, pin });
          if (!res.ok) {
            // Chowdeck's price moved since we showed it: show the new price and let the buyer pay again.
            if (res.riderKobo !== undefined && quoteKey !== null) {
              setQuoted({ key: quoteKey, riderKobo: res.riderKobo, error: "" });
              setAskPin(false);
              toast.info(res.error);
            }
            return res;
          }
          setAskPin(false);
          toast.success(res.message ?? "Paid");
          router.push("/dashboard/orders?tab=buying&paid=1");
          return res;
        }}
      />
    </div>
  );
}
