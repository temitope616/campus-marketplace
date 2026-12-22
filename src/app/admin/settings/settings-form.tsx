"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { updateSettingsAction } from "@/features/admin/manage-actions";
import { computeOrderFees } from "@/lib/fees";
import { formatKobo } from "@/lib/money";
import { cn } from "@/lib/utils";

type Values = {
  commissionType: "percent" | "fixed";
  commissionRate: string;
  commissionFixed: string;
  deliveryEarningType: "percent" | "fixed";
  deliveryEarningRate: string;
  deliveryEarningFixed: string;
  marketplacePaymentsEnabled: boolean;
  listingApprovalRequired: boolean;
  withdrawalsRequireApproval: boolean;
  autoReleaseDays: string;
  minWithdrawal: string;
  maxImagesPerListing: string;
  contactEmail: string;
  contactPhone: string;
  chowdeckAutoTopUp: boolean;
  chowdeckTopUpThreshold: string;
  chowdeckTopUpAmount: string;
};

const input = "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm tabular outline-none focus:border-ring focus:ring-3 focus:ring-ring/15 disabled:opacity-60";
const n = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function SettingsForm({ initial, canEdit }: { initial: Values; canEdit: boolean }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [example, setExample] = useState("50000");
  const [exampleRider, setExampleRider] = useState("1500");
  const [pending, start] = useTransition();
  const set = <K extends keyof Values>(k: K, value: Values[K]) => setV((prev) => ({ ...prev, [k]: value }));

  const fees = {
    commissionType: v.commissionType,
    commissionRate: n(v.commissionRate),
    commissionFixedKobo: Math.round(n(v.commissionFixed) * 100),
    deliveryEarningType: v.deliveryEarningType,
    deliveryEarningRate: n(v.deliveryEarningRate),
    deliveryEarningFixedKobo: Math.round(n(v.deliveryEarningFixed) * 100),
  };
  const exampleKobo = Math.max(100, Math.round(n(example))) * 100;
  const meetup = computeOrderFees(exampleKobo, 0, fees);
  const delivered = computeOrderFees(exampleKobo, Math.max(0, Math.round(n(exampleRider))) * 100, fees);

  function save() {
    start(async () => {
      const res = await updateSettingsAction(v);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <fieldset disabled={!canEdit || pending} className="space-y-6">
        <Card title="Your earning on each item sold" description="Taken from the seller's payout when a secure order completes.">
          <TypeToggle value={v.commissionType} onChange={(t) => set("commissionType", t)} />
          {v.commissionType === "percent" ? (
            <Field label="Commission (%)" hint="e.g. 5 = 5% of the item price">
              <input className={input} inputMode="decimal" value={v.commissionRate} onChange={(e) => set("commissionRate", e.target.value)} />
            </Field>
          ) : (
            <Field label="Fixed fee per item (₦)" hint="Same amount on every sale (never more than the item price)">
              <input className={input} inputMode="numeric" value={v.commissionFixed} onChange={(e) => set("commissionFixed", e.target.value)} />
            </Field>
          )}
        </Card>

        <Card title="Delivery (Chowdeck)" description="The buyer pays Chowdeck's live price for the rider plus your delivery earning. CampusCycle books and pays the rider from its Chowdeck wallet.">
          <p className="mb-2 text-sm font-medium">Your earning on each delivery</p>
          <TypeToggle value={v.deliveryEarningType} onChange={(t) => set("deliveryEarningType", t)} />
          {v.deliveryEarningType === "percent" ? (
            <Field label="Percentage of the rider price (%)">
              <input className={input} inputMode="decimal" value={v.deliveryEarningRate} onChange={(e) => set("deliveryEarningRate", e.target.value)} />
            </Field>
          ) : (
            <Field label="Fixed amount per delivery (₦)">
              <input className={input} inputMode="numeric" value={v.deliveryEarningFixed} onChange={(e) => set("deliveryEarningFixed", e.target.value)} />
            </Field>
          )}
        </Card>

        <Card title="Chowdeck wallet top-ups" description="Chowdeck takes each rider's fee from CampusCycle's Chowdeck wallet when the rider is booked. When the balance drops below the threshold, a Paystack transfer sends the top-up amount from your Paystack balance.">
          <Toggle label="Top up the Chowdeck wallet automatically" checked={v.chowdeckAutoTopUp} onChange={(c) => set("chowdeckAutoTopUp", c)} />
          <div className="mt-1 grid gap-4 sm:grid-cols-2">
            <Field label="Top up when the balance is below (₦)">
              <input className={input} inputMode="numeric" value={v.chowdeckTopUpThreshold} onChange={(e) => set("chowdeckTopUpThreshold", e.target.value)} />
            </Field>
            <Field label="Amount to send each time (₦)" hint="At least ₦100. Fewer, larger top-ups cost fewer Paystack transfer fees.">
              <input className={input} inputMode="numeric" value={v.chowdeckTopUpAmount} onChange={(e) => set("chowdeckTopUpAmount", e.target.value)} />
            </Field>
          </div>
        </Card>

        <Card title="Secure payments (escrow)">
          <Toggle label="Allow buying with wallet (escrow)" checked={v.marketplacePaymentsEnabled} onChange={(c) => set("marketplacePaymentsEnabled", c)} />
          <Toggle label="Withdrawals need admin approval" checked={v.withdrawalsRequireApproval} onChange={(c) => set("withdrawalsRequireApproval", c)} />
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label="Auto-release after (days)">
              <input className={input} inputMode="numeric" value={v.autoReleaseDays} onChange={(e) => set("autoReleaseDays", e.target.value)} />
            </Field>
            <Field label="Minimum withdrawal (₦)">
              <input className={input} inputMode="numeric" value={v.minWithdrawal} onChange={(e) => set("minWithdrawal", e.target.value)} />
            </Field>
          </div>
        </Card>

        <Card title="Listings & contact">
          <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">Every new or edited listing waits for your approval in Listing reviews before buyers can see it. Every listing must have at least one photo.</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            <Field label="Max photos per listing">
              <input className={input} inputMode="numeric" value={v.maxImagesPerListing} onChange={(e) => set("maxImagesPerListing", e.target.value)} />
            </Field>
            <Field label="Support email">
              <input className={input} type="email" value={v.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} />
            </Field>
            <Field label="Support phone">
              <input className={input} value={v.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} />
            </Field>
          </div>
        </Card>

        {canEdit && (
          <Button onClick={save} className="w-full sm:w-auto">
            {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
            Save settings
          </Button>
        )}
      </fieldset>

      <aside className="lg:sticky lg:top-32 lg:self-start">
        <div className="rounded-xl border border-border bg-card p-5 shadow-card">
          <p className="text-sm font-semibold">Earnings preview</p>
          <label className="mt-3 block text-xs text-muted-foreground">
            Example item price (₦)
            <input className={cn(input, "mt-1")} inputMode="numeric" value={example} onChange={(e) => setExample(e.target.value)} />
          </label>
          <label className="mt-3 block text-xs text-muted-foreground">
            Example Chowdeck rider price (₦)
            <input className={cn(input, "mt-1")} inputMode="numeric" value={exampleRider} onChange={(e) => setExampleRider(e.target.value)} />
          </label>
          <Preview title="Meet on campus" f={meetup} />
          <Preview title="With Chowdeck delivery" f={delivered} />
          <p className="mt-3 text-xs text-muted-foreground">With delivery, the rider price also passes through you to Chowdeck; it isn&apos;t earnings.</p>
        </div>
      </aside>
    </div>
  );
}

function Preview({ title, f }: { title: string; f: ReturnType<typeof computeOrderFees> }) {
  return (
    <div className="mt-4 border-t border-border pt-3 text-sm">
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">{title}</p>
      <Line label="Buyer pays" value={formatKobo(f.totalKobo)} />
      <Line label="Seller receives" value={formatKobo(f.sellerPayoutKobo)} />
      <Line label="You earn" value={formatKobo(f.platformEarningKobo)} strong />
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <p className={cn("flex justify-between py-0.5", strong && "font-semibold text-primary")}>
      <span>{label}</span>
      <span className="tabular">{value}</span>
    </p>
  );
}

function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-card">
      <h2 className="font-sans text-base font-semibold tracking-normal">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="mt-3 block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

function TypeToggle({ value, onChange }: { value: "percent" | "fixed"; onChange: (v: "percent" | "fixed") => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
      {(["percent", "fixed"] as const).map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onChange(t)}
          aria-pressed={value === t}
          className={cn("h-9 rounded-md text-sm font-medium", value === t ? "bg-card shadow-card" : "text-muted-foreground")}
        >
          {t === "percent" ? "Percentage (%)" : "Fixed price (₦)"}
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (c: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 py-2 text-sm">
      {label}
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[var(--primary)]" />
    </label>
  );
}
