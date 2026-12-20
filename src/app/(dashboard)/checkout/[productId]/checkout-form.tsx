"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Minus, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DeliveryPicker, SummaryRow as Row } from "@/components/checkout/delivery-picker";
import { PinDialog } from "@/components/shared/pin-dialog";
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
  savedPhone,
  balanceKobo,
  fees,
  autoReleaseDays,
}: {
  product: { id: string; title: string; priceNaira: number; listPrice: number; chowdeck: boolean; stock: number };
  initialQuantity: number;
  hasPin: boolean;
  offerId: string;
  savedAddress: string;
  savedPhone: string;
  balanceKobo: number;
  fees: FeeSettings;
  autoReleaseDays: number;
}) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(initialQuantity);
  const [delivery, setDelivery] = useState<"meetup" | "chowdeck">("meetup");
  // Delivery goes to the address saved on the buyer's profile automatically (editable for this order).
  const [address, setAddress] = useState(savedAddress);
  const [phone, setPhone] = useState(savedPhone);
  const [askPin, setAskPin] = useState(false);

  const itemKobo = product.priceNaira * 100 * quantity;
  const breakdown = computeOrderFees(itemKobo, delivery === "chowdeck", fees);
  const deliveryOnly = computeOrderFees(itemKobo, true, fees);
  const shortBy = Math.max(0, breakdown.totalKobo - balanceKobo);
  const setQty = (n: number) => setQuantity(Math.min(Math.max(1, n), product.stock));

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
        address={address}
        onAddress={setAddress}
        phone={phone}
        onPhone={setPhone}
        savedAddress={savedAddress}
        deliveryLabel={formatKobo(deliveryOnly.deliveryBaseKobo + deliveryOnly.deliveryEarningKobo)}
      />

      <section className="rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="font-sans text-base font-semibold tracking-normal">Summary</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <Row label={quantity > 1 ? `Item (${quantity} × ${formatNaira(product.priceNaira)})` : "Item"} value={formatKobo(breakdown.itemKobo)} />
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
        The seller only gets paid after they mark the package as sent and you confirm you received it. If something&apos;s wrong, report it and we&apos;ll hold the money. If you don&apos;t respond within {autoReleaseDays} days of the seller sending it, payment is released automatically.
      </p>

      {shortBy > 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">You need {formatKobo(shortBy)} more in your wallet. Top up a little extra, since Paystack&apos;s fee is deducted from top-ups.</p>
          <Button asChild className="h-12 w-full">
            <Link href="/dashboard/wallet">Top up wallet</Link>
          </Button>
        </div>
      ) : (
        <Button className="h-12 w-full text-base" onClick={() => setAskPin(true)}>
          Pay {formatKobo(breakdown.totalKobo)} from wallet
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
          const res = await createOrderAction({ productId: product.id, quantity, delivery, address, phone, offerId, pin });
          if (!res.ok) return res;
          setAskPin(false);
          toast.success(res.message ?? "Paid");
          router.push("/dashboard/orders?tab=buying&paid=1");
          return res;
        }}
      />
    </div>
  );
}
