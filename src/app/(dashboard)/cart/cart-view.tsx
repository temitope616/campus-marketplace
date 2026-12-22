"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DeliveryPicker, SummaryRow as Row, type Coords, type QuoteState } from "@/components/checkout/delivery-picker";
import { ListingImage } from "@/components/listings/listing-image";
import { PinDialog } from "@/components/shared/pin-dialog";
import { removeFromCartAction, updateCartQuantityAction } from "@/features/cart/actions";
import type { CartRow } from "@/features/cart/queries";
import { quoteCartDeliveryAction } from "@/features/delivery/actions";
import { checkoutCartAction } from "@/features/orders/actions";
import { cartLines, type FeeSettings } from "@/lib/fees";
import { formatKobo, formatNaira } from "@/lib/money";

export function CartView({
  items,
  hasPin,
  paymentsOn,
  balanceKobo,
  savedAddress,
  savedArea,
  savedCoords,
  savedPhone,
  fees,
}: {
  items: CartRow[];
  hasPin: boolean;
  paymentsOn: boolean;
  balanceKobo: number;
  savedAddress: string;
  savedArea: string;
  savedCoords: Coords;
  savedPhone: string;
  fees: FeeSettings;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [delivery, setDelivery] = useState<"meetup" | "chowdeck">("meetup");
  const [area, setArea] = useState(savedArea);
  const [address, setAddress] = useState(savedAddress);
  const [phone, setPhone] = useState(savedPhone);
  const [coords, setCoords] = useState<Coords>(savedCoords);
  const [askPin, setAskPin] = useState(false);
  // Live Chowdeck price per seller (one rider per seller).
  const [quoted, setQuoted] = useState<{ key: string; riderBySeller: Record<string, number> | null; error: string } | null>(null);

  const unavailable = (i: CartRow) => i.deleted || i.status !== "active" || i.stock < 1;
  const tooMany = (i: CartRow) => !unavailable(i) && i.quantity > i.stock;
  const blocked = items.some((i) => unavailable(i) || tooMany(i));
  const buyable = items.filter((i) => !unavailable(i));

  const delivered = delivery === "chowdeck";
  const canQuote = area.trim().length >= 3 || coords !== null;
  const cartKey = buyable.map((i) => `${i.productId}:${i.quantity}`).join(",");
  // A quote only counts for the exact details (and cart) it was asked for; anything else is still loading.
  const quoteKey = delivered && canQuote && cartKey !== "" ? JSON.stringify([area.trim(), coords?.lat ?? null, coords?.lng ?? null, cartKey]) : null;
  const current = quoteKey !== null && quoted?.key === quoteKey ? quoted : null;
  const quoting = quoteKey !== null && current === null;
  const riderBySeller = current?.riderBySeller ?? null;
  const quoteError = current?.error ?? "";
  // Same pricing function the server uses, so this total is exactly what's charged.
  const lines = cartLines(buyable, delivered ? (riderBySeller ?? {}) : null, fees);
  const itemsKobo = lines.reduce((s, l) => s + l.fees.itemKobo, 0);
  const deliveryKobo = lines.reduce((s, l) => s + l.fees.deliveryBaseKobo + l.fees.deliveryEarningKobo, 0);
  const totalKobo = itemsKobo + deliveryKobo;
  const sellers = new Set(buyable.map((i) => i.sellerId)).size;
  const shortBy = Math.max(0, totalKobo - balanceKobo);
  const quote: QuoteState = quoting ? { state: "loading" } : quoteError ? { state: "error", message: quoteError } : riderBySeller ? { state: "ready", label: sellers > 1 ? `${formatKobo(deliveryKobo)} for ${sellers} sellers` : formatKobo(deliveryKobo) } : { state: "idle" };
  const readyToPay = !delivered || (riderBySeller !== null && !quoting && !quoteError);

  // Ask Chowdeck for each seller's price shortly after the buyer stops typing (and when the cart changes).
  useEffect(() => {
    if (quoteKey === null) return;
    let live = true;
    const timer = setTimeout(async () => {
      const res = await quoteCartDeliveryAction({ area: area.trim(), lat: coords?.lat ?? null, lng: coords?.lng ?? null });
      if (!live) return;
      setQuoted(res.ok ? { key: quoteKey, riderBySeller: res.riderBySeller, error: "" } : { key: quoteKey, riderBySeller: null, error: res.error });
    }, 700);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [quoteKey, area, coords]);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Something went wrong");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-border bg-card shadow-card">
        <ul className="divide-y divide-border">
          {items.map((i) => (
            <li key={i.productId} className="flex gap-3 p-4">
              <Link href={`/listings/${i.productId}`} className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                <ListingImage publicId={i.image} alt="" sizes="80px" />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/listings/${i.productId}`} className="line-clamp-2 text-sm font-medium hover:underline">
                    {i.title}
                  </Link>
                  <button type="button" onClick={() => run(() => removeFromCartAction(i.productId))} disabled={pending} aria-label={`Remove ${i.title}`} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-destructive">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">From {i.sellerName}</p>
                {unavailable(i) ? (
                  <p className="mt-2 text-xs font-medium text-destructive">No longer available — remove it to continue.</p>
                ) : (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <Button type="button" size="icon" variant="outline" className="size-8" aria-label="Fewer" disabled={pending || i.quantity <= 1} onClick={() => run(() => updateCartQuantityAction(i.productId, i.quantity - 1))}>
                        <Minus />
                      </Button>
                      <span className="w-9 text-center text-sm font-semibold tabular">{i.quantity}</span>
                      <Button type="button" size="icon" variant="outline" className="size-8" aria-label="More" disabled={pending || i.quantity >= i.stock} onClick={() => run(() => updateCartQuantityAction(i.productId, i.quantity + 1))}>
                        <Plus />
                      </Button>
                      <span className="ml-2 text-xs text-muted-foreground">{i.stock} available</span>
                    </div>
                    <p className="text-sm font-semibold tabular">
                      {i.quantity > 1 && <span className="mr-1 text-xs font-normal text-muted-foreground">{i.quantity} × {formatNaira(i.price)} =</span>}
                      {formatNaira(i.price * i.quantity)}
                    </p>
                  </div>
                )}
                {tooMany(i) && <p className="mt-1 text-xs font-medium text-destructive">Only {i.stock} left — reduce the quantity.</p>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {buyable.length > 0 && (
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
          note={sellers > 1 ? `Your items come from ${sellers} sellers, so ${sellers} riders: one delivery fee per seller. Each rider is booked when that seller has your items ready.` : undefined}
        />
      )}

      <section className="rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="font-sans text-base font-semibold tracking-normal">Summary</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <Row label={`Items (${buyable.reduce((s, i) => s + i.quantity, 0)} pieces)`} value={formatKobo(itemsKobo)} />
          {delivered && <Row label={sellers > 1 ? `Chowdeck delivery (${sellers} sellers)` : "Chowdeck delivery"} value={riderBySeller ? formatKobo(deliveryKobo) : "—"} />}
          <div className="border-t border-border pt-2">
            <Row label="Total" value={formatKobo(totalKobo)} bold />
          </div>
          <Row label="Wallet balance" value={formatKobo(balanceKobo)} muted />
        </dl>
        <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
          Each item becomes its own order. Every seller is paid only after they send their package and you confirm you received it.
        </p>
      </section>

      {!paymentsOn ? (
        <p className="rounded-lg bg-warning-tint px-3.5 py-3 text-sm text-warning">Secure payments are currently turned off.</p>
      ) : shortBy > 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">You need {formatKobo(shortBy)} more in your wallet. Top up a little extra, since Paystack&apos;s fee is deducted from top-ups.</p>
          <Button asChild className="h-12 w-full">
            <Link href="/dashboard/wallet">Top up wallet</Link>
          </Button>
        </div>
      ) : (
        <Button className="h-12 w-full text-base" disabled={blocked || buyable.length === 0 || pending || !readyToPay} onClick={() => setAskPin(true)}>
          {readyToPay ? `Pay ${formatKobo(totalKobo)} for ${buyable.length} item${buyable.length === 1 ? "" : "s"}` : quoting ? "Getting delivery prices…" : "Add your delivery area to see the price"}
        </Button>
      )}

      <PinDialog
        open={askPin}
        onOpenChange={setAskPin}
        hasPin={hasPin}
        title={`Pay ${formatKobo(totalKobo)}`}
        description="Enter your 4-digit transaction PIN to pay for everything in your cart from your wallet."
        confirmLabel="Pay now"
        onSubmit={async (pin) => {
          const res = await checkoutCartAction({ delivery, area: area.trim(), address, phone, lat: coords?.lat ?? null, lng: coords?.lng ?? null, riderBySeller: riderBySeller ?? undefined, pin });
          if (!res.ok) {
            // Chowdeck's prices moved since we showed them: show the new ones and let the buyer pay again.
            if (res.riderBySeller && quoteKey !== null) {
              setQuoted({ key: quoteKey, riderBySeller: res.riderBySeller, error: "" });
              setAskPin(false);
              toast.info(res.error);
            }
            return res;
          }
          setAskPin(false);
          toast.success(res.message ?? "Paid");
          window.dispatchEvent(new CustomEvent("cc:cart", { detail: 0 }));
          router.push("/dashboard/orders?tab=buying&paid=1");
          return res;
        }}
      />
    </div>
  );
}
