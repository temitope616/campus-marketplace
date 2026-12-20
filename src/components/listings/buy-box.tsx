"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Minus, Plus, ShieldCheck, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { addToCartAction } from "@/features/cart/actions";
import { formatNaira } from "@/lib/money";

/** Quantity picker + "Buy now" + "Add to cart" for a listing with one or more pieces in stock. */
export function BuyBox({ productId, price, available, loggedIn }: { productId: string; price: number; available: number; loggedIn: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [qty, setQty] = useState(1);
  const [pending, start] = useTransition();
  const set = (n: number) => setQty(Math.min(Math.max(1, n), available));

  function addToCart() {
    if (!loggedIn) return router.push(`/login?next=${encodeURIComponent(pathname)}`);
    start(async () => {
      const res = await addToCartAction(productId, qty);
      if (res.ok) {
        toast.success(res.message, { action: { label: "View cart", onClick: () => router.push("/cart") } });
        window.dispatchEvent(new CustomEvent("cc:cart", { detail: res.count }));
        router.refresh();
      } else if (res.needsLogin) router.push(`/login?next=${encodeURIComponent(pathname)}`);
      else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-2">
      {available > 1 && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
          <div>
            <p className="text-sm font-medium">Quantity</p>
            <p className="text-xs text-muted-foreground">{available} available</p>
          </div>
          <div className="flex items-center gap-1">
            <Button type="button" size="icon" variant="outline" className="size-9" aria-label="Fewer" onClick={() => set(qty - 1)} disabled={qty <= 1}>
              <Minus />
            </Button>
            <input
              value={qty}
              onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 1)}
              inputMode="numeric"
              aria-label="Quantity"
              className="h-9 w-12 rounded-md border border-input bg-card text-center text-sm tabular outline-none focus:border-ring"
            />
            <Button type="button" size="icon" variant="outline" className="size-9" aria-label="More" onClick={() => set(qty + 1)} disabled={qty >= available}>
              <Plus />
            </Button>
          </div>
        </div>
      )}
      {qty > 1 && (
        <p className="text-right text-sm text-muted-foreground">
          {qty} × {formatNaira(price)} = <span className="font-semibold text-foreground tabular">{formatNaira(price * qty)}</span>
        </p>
      )}
      <Button asChild className="h-12 w-full text-[0.9375rem]">
        <Link href={`/checkout/${productId}${qty > 1 ? `?qty=${qty}` : ""}`}>
          <ShieldCheck data-icon="inline-start" /> Buy now securely
        </Link>
      </Button>
      <Button variant="outline" className="h-12 w-full text-[0.9375rem]" onClick={addToCart} disabled={pending}>
        {pending ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <ShoppingCart data-icon="inline-start" />}
        Add to cart
      </Button>
    </div>
  );
}
