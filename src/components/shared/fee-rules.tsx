import { getPlatformSettings } from "@/features/settings/queries";
import { feeRules } from "@/lib/policy";
import { formatKobo } from "@/lib/money";
import { cn } from "@/lib/utils";

/** The single "who pays what" table, with the commission the admin has currently set. */
export async function FeeRules({ className, compact = false }: { className?: string; compact?: boolean }) {
  const s = await getPlatformSettings();
  const commission =
    s.commissionType === "percent" ? `${s.commissionRate}% of the item price` : `${formatKobo(s.commissionFixedKobo)} per item sold`;

  return (
    <dl className={cn("divide-y divide-border overflow-hidden rounded-xl border border-border bg-card", className)}>
      {feeRules.map((rule) => (
        <div key={rule.who} className={cn("grid gap-1 px-4 py-3 sm:grid-cols-[9rem_1fr] sm:gap-4", compact && "py-2.5")}>
          <dt className="text-sm font-semibold">{rule.who}</dt>
          <dd className="text-sm">
            <span className="font-medium text-foreground">
              {rule.what}
              {rule.who === "Seller" && <span className="text-primary"> — currently {commission}</span>}
            </span>
            {!compact && <span className="mt-0.5 block text-muted-foreground">{rule.detail}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
