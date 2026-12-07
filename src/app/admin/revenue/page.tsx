import { getRecentDeposits, getRevenue } from "@/features/admin/manage-queries";
import { TimeAgo } from "@/components/shared/time-ago";
import { formatKobo } from "@/lib/money";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Revenue" };

export default async function RevenuePage() {
  await requireAdmin();
  const [{ totals, flows, monthly }, deposits] = await Promise.all([getRevenue(), getRecentDeposits()]);
  const max = Math.max(1, ...monthly.map((m) => m.earned));

  const cards = [
    { label: "Total earned", value: formatKobo(totals.commission + totals.delivery + totals.featured), strong: true },
    { label: "From item commission", value: formatKobo(totals.commission) },
    { label: "From deliveries", value: formatKobo(totals.delivery) },
    { label: `From featured listings (${totals.featuredCount})`, value: formatKobo(totals.featured) },
    { label: "Last 30 days", value: formatKobo(totals.last30) },
  ];
  const money = [
    { label: "Completed sales value", value: formatKobo(flows.gmv) },
    { label: "Held in escrow now", value: formatKobo(flows.escrow) },
    { label: "In user wallets", value: formatKobo(flows.wallets) },
    { label: "Total deposits", value: formatKobo(flows.deposits) },
    { label: "Total withdrawn", value: formatKobo(flows.withdrawn) },
  ];

  return (
    <>
      <h1 className="text-2xl font-semibold">Revenue</h1>
      <p className="mt-1 text-sm text-muted-foreground">Order earnings are recorded when an order completes ({totals.orders} completed so far). Featured-listing fees are earned when paid.</p>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className={`rounded-xl p-4 shadow-card ${c.strong ? "bg-panel text-white" : "border border-border bg-card"}`}>
            <p className={`text-xs ${c.strong ? "text-white/70" : "text-muted-foreground"}`}>{c.label}</p>
            <p className="mt-1 text-xl font-semibold tabular sm:text-2xl">{c.value}</p>
          </div>
        ))}
      </div>

      <section className="mt-6 rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="font-sans text-base font-semibold tracking-normal">Monthly earnings</h2>
        {monthly.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No earnings yet.</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {monthly.map((m) => (
              <li key={m.month} className="grid grid-cols-[80px_1fr_100px] items-center gap-3 text-sm">
                <span className="text-muted-foreground">{m.month}</span>
                <span className="h-3 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(m.earned / max) * 100}%` }} />
                </span>
                <span className="text-right font-medium tabular">{formatKobo(m.earned)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6 rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="font-sans text-base font-semibold tracking-normal">Money on the platform</h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {money.map((m) => (
            <div key={m.label}>
              <dt className="text-xs text-muted-foreground">{m.label}</dt>
              <dd className="font-semibold tabular">{m.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">Your Paystack balance should always cover escrow + user wallets. Never spend that money — only your earnings are yours.</p>
      </section>

      <section className="mt-6 rounded-xl border border-border bg-card p-5 shadow-card">
        <h2 className="font-sans text-base font-semibold tracking-normal">Recent deposits</h2>
        <ul className="mt-3 divide-y divide-border text-sm">
          {deposits.map((d) => (
            <li key={d.reference} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate">{d.email}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                <TimeAgo date={d.createdAt} /> · {d.status}
              </span>
              <span className="w-24 shrink-0 text-right font-medium tabular">{formatKobo(d.amount ?? 0)}</span>
            </li>
          ))}
          {deposits.length === 0 && <li className="py-2 text-muted-foreground">No deposits yet.</li>}
        </ul>
      </section>
    </>
  );
}
