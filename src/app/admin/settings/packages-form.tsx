"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { updatePackageAction } from "@/features/featured/actions";
import type { FeaturedPackage } from "@/features/featured/queries";

const input = "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15 disabled:opacity-60";

/** Super admin: featured-listing prices. Each package saves on its own. */
export function PackagesForm({ packages, canEdit }: { packages: FeaturedPackage[]; canEdit: boolean }) {
  return (
    <section className="mt-6 rounded-xl border border-border bg-card p-5 shadow-card">
      <h2 className="font-sans text-base font-semibold tracking-normal">Featured listing prices</h2>
      <p className="mt-1 text-sm text-muted-foreground">Sellers can pay from their wallet to put a listing at the top. This money is 100% your earnings.</p>
      <ul className="mt-4 space-y-3">
        {packages.map((p) => (
          <PackageRow key={p.id} pkg={p} canEdit={canEdit} />
        ))}
      </ul>
    </section>
  );
}

function PackageRow({ pkg, canEdit }: { pkg: FeaturedPackage; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [days, setDays] = useState(String(pkg.durationDays));
  const [price, setPrice] = useState(String(pkg.priceKobo / 100));
  const [active, setActive] = useState(pkg.isActive);

  function save() {
    start(async () => {
      const res = await updatePackageAction({ id: pkg.id, durationDays: Number(days), priceNaira: Number(price), isActive: active });
      if (res.ok) {
        toast.success("Package saved");
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <li className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
      <label className="text-xs text-muted-foreground">
        Days
        <input className={input} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} disabled={!canEdit} />
      </label>
      <label className="text-xs text-muted-foreground">
        Price (₦)
        <input className={input} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))} disabled={!canEdit} />
      </label>
      <label className="flex h-10 items-center gap-2 text-sm">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} disabled={!canEdit} className="size-4 accent-primary" />
        On sale
      </label>
      <Button variant="outline" onClick={save} disabled={!canEdit || pending}>
        {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
        Save
      </Button>
    </li>
  );
}
