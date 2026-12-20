"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ditherBurst } from "@/components/fx/dither-burst";
import { buyFeatureAction } from "@/features/featured/actions";
import type { FeaturedPackage } from "@/features/featured/queries";
import { formatKobo } from "@/lib/money";
import { cn } from "@/lib/utils";

export function PromoteForm({ productId, packages, balanceKobo }: { productId: string; packages: FeaturedPackage[]; balanceKobo: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState(packages[Math.min(1, packages.length - 1)].id);
  const pkg = packages.find((p) => p.id === selected)!;
  const shortBy = pkg.priceKobo - balanceKobo;

  function buy() {
    start(async () => {
      const res = await buyFeatureAction(productId, pkg.id);
      if (res.ok) {
        ditherBurst();
        toast.success(res.message);
        router.push("/dashboard/listings");
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Choose how long" className="grid gap-3 sm:grid-cols-3">
        {packages.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={p.id === selected}
            onClick={() => setSelected(p.id)}
            className={cn(
              "rounded-xl border bg-card p-4 text-left shadow-card transition-[border-color,box-shadow] outline-none focus-visible:ring-3 focus-visible:ring-ring/30",
              p.id === selected ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-primary/40"
            )}
          >
            <span className="block text-sm text-muted-foreground">{p.durationDays} days</span>
            <span className="mt-1 block text-xl font-semibold tabular">{formatKobo(p.priceKobo)}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{formatKobo(Math.round(p.priceKobo / p.durationDays))} per day</span>
          </button>
        ))}
      </div>

      <p className="text-sm text-muted-foreground">
        Wallet balance: <span className="font-medium text-foreground tabular">{formatKobo(balanceKobo)}</span>
      </p>

      {shortBy > 0 ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">You need {formatKobo(shortBy)} more in your wallet. Top up a little extra, since Paystack&apos;s fee is deducted from top-ups.</p>
          <Button asChild className="h-12 w-full sm:w-auto">
            <Link href="/dashboard/wallet">Top up wallet</Link>
          </Button>
        </div>
      ) : (
        <Button className="h-12 w-full text-base sm:w-auto" onClick={buy} disabled={pending}>
          {pending ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Sparkles data-icon="inline-start" />}
          Pay {formatKobo(pkg.priceKobo)} from wallet
        </Button>
      )}
    </div>
  );
}
