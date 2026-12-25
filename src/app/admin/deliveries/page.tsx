import Link from "next/link";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { deliveries } from "@/db/schema";
import { TimeAgo } from "@/components/shared/time-ago";
import { getDeliveriesForAdmin, getDeliveryCounts, getDeliveryMoney, getRecentTopUps, getStrikeLeaders, getUnappliedEvents, type AdminDeliveryTab } from "@/features/delivery/queries";
import { readSettings } from "@/features/settings/queries";
import { getVirtualAccount, getWalletBalance, getWalletHistory, isChowdeckConfigured, isChowdeckTestMode } from "@/lib/chowdeck";
import { ACTIVE_STATUSES, STRIKE_ALERT_AT, STRIKE_WINDOW_DAYS, sellerPaysRebook } from "@/lib/delivery-rules";
import { formatKobo } from "@/lib/money";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { DeliveryControls, TopUpNowButton } from "../admin-controls";

export const metadata = { title: "Deliveries" };

const tabs: { key: AdminDeliveryTab | "strikes" | "log"; label: string }[] = [
  { key: "attention", label: "Needs attention" },
  { key: "active", label: "On the way" },
  { key: "waiting", label: "Waiting for seller" },
  { key: "delivered", label: "Delivered" },
  { key: "closed", label: "Cancelled" },
  { key: "strikes", label: "Strikes" },
  { key: "log", label: "Webhooks & wallet log" },
];

const statusStyle: Record<string, string> = {
  failed: "bg-destructive/10 text-destructive",
  cancelled: "bg-muted text-muted-foreground",
  delivered: "bg-brand-tint text-accent-foreground",
  awaiting_seller: "bg-warning-tint text-warning",
};

export default async function AdminDeliveriesPage({ searchParams }: PageProps<"/admin/deliveries">) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const tab = tabs.find((t) => t.key === params.tab)?.key ?? "attention";
  const configured = isChowdeckConfigured();

  const [settings, counts, money, topUps, balance, account] = await Promise.all([
    readSettings(),
    getDeliveryCounts(),
    getDeliveryMoney(),
    getRecentTopUps(),
    configured ? getWalletBalance().catch(() => null) : Promise.resolve(null),
    configured ? getVirtualAccount().catch(() => null) : Promise.resolve(null),
  ]);
  const absorbed = money.cost - money.refunded - money.charged - money.penalties - money.buyerPaid;

  return (
    <>
      <h1 className="text-2xl font-semibold">Deliveries</h1>
      <p className="mt-1 text-sm text-muted-foreground">Chowdeck riders CampusCycle booked for buyers. Riders are paid from CampusCycle&apos;s Chowdeck wallet; buyers paid the rider price with their order.</p>

      <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="rounded-xl border border-border bg-card p-4 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">
                Chowdeck wallet {isChowdeckTestMode() && <span className="ml-1 rounded bg-warning-tint px-1.5 py-0.5 text-[0.6875rem] text-warning">test keys</span>}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular">{!configured ? "Not configured" : balance === null ? "Couldn't load" : formatKobo(balance)}</p>
              {balance !== null && balance < settings.chowdeckTopUpThresholdKobo && <p className="text-xs font-medium text-destructive">Below the top-up threshold ({formatKobo(settings.chowdeckTopUpThresholdKobo)})</p>}
            </div>
            {admin.isSuperAdmin && configured && <TopUpNowButton />}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Auto top-up {settings.chowdeckAutoTopUp ? "on" : "off"}: send {formatKobo(settings.chowdeckTopUpAmountKobo)} when below {formatKobo(settings.chowdeckTopUpThresholdKobo)}.{" "}
            <Link href="/admin/settings" className="font-medium text-primary underline-offset-2 hover:underline">
              Change
            </Link>
          </p>
          {account && (
            <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs">
              Top up by bank transfer to <span className="font-mono font-semibold">{account.account_number}</span> · {account.bank_name} · {account.account_name}
            </p>
          )}
          {topUps.length > 0 && (
            <ul className="mt-3 space-y-1 text-xs">
              {topUps.slice(0, 5).map((t) => (
                <li key={t.id} className="flex justify-between gap-2">
                  <span>
                    {formatKobo(t.amountKobo)} · <span className={cn(t.status === "failed" && "text-destructive", t.status === "success" && "text-primary")}>{t.status}</span>
                    {t.reason && <span className="text-muted-foreground"> · {t.reason}</span>}
                  </span>
                  <TimeAgo date={t.createdAt} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-4 shadow-card">
          <p className="text-sm font-semibold">Rider money (all time)</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
            <Item label="Buyers paid for riders">{formatKobo(money.charged)}</Item>
            <Item label="Chowdeck charged">{formatKobo(money.cost)}</Item>
            <Item label="Refunded by Chowdeck">{formatKobo(money.refunded)}</Item>
            <Item label="Seller re-booking penalties">{formatKobo(money.penalties)}</Item>
            <Item label="Buyer-paid redeliveries">{formatKobo(money.buyerPaid)}</Item>
            <Item label={absorbed >= 0 ? "CampusCycle absorbed" : "CampusCycle kept"}>
              <span className={cn(absorbed > 0 && "text-destructive")}>{formatKobo(Math.abs(absorbed))}</span>
            </Item>
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            Price changes between checkout and booking are absorbed by CampusCycle. Your delivery earning is on the Revenue page. {counts.active} on the way · {counts.waiting} waiting for sellers · {counts.failed} failed.
          </p>
        </section>
      </div>

      <nav className="mt-5 flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <Link key={t.key} href={`/admin/deliveries?tab=${t.key}`} className={cn("inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium", tab === t.key ? "border-primary bg-brand-tint text-accent-foreground" : "border-border hover:bg-muted")}>
            {t.label}
            {t.key === "attention" && counts.failed > 0 && <span className="ml-1.5 rounded-full bg-destructive px-1.5 text-[0.6875rem] text-white">{counts.failed}</span>}
          </Link>
        ))}
      </nav>

      {tab === "strikes" ? <Strikes /> : tab === "log" ? <Log configured={configured} /> : <List tab={tab} />}
    </>
  );
}

async function List({ tab }: { tab: AdminDeliveryTab }) {
  const rows = await getDeliveriesForAdmin(tab);
  if (rows.length === 0) return <p className="mt-4 rounded-xl border border-dashed border-input p-8 text-center text-sm text-muted-foreground">Nothing here.</p>;
  return (
    <ul className="mt-4 space-y-3">
      {rows.map(({ d, buyerName, buyerEmail, sellerName, sellerEmail, orders, events, redeliveryOverdue }) => {
        const drift = d.costKobo - d.refundedKobo - d.chargedKobo - d.sellerPenaltyKobo - d.buyerPaidKobo;
        return (
          <li key={d.id} className="rounded-xl border border-border bg-card p-4 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium">{orders.map((o) => `${o.quantity > 1 ? `${o.quantity} × ` : ""}${o.title ?? "Deleted listing"}`).join(", ") || "No orders"}</p>
                <p className="text-xs text-muted-foreground">
                  Seller {sellerName ?? "—"} ({sellerEmail ?? "—"}) → Buyer {buyerName ?? "—"} ({buyerEmail ?? "—"}) · paid <TimeAgo date={d.createdAt} />
                </p>
              </div>
              <span className={cn("shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold", statusStyle[d.status] ?? "bg-brand-tint text-accent-foreground")}>
                {d.status.replace("_", " ")}
                {d.chowdeckStatus && d.chowdeckStatus !== d.status && <span className="font-normal"> (Chowdeck: {d.chowdeckStatus})</span>}
              </span>
            </div>

            <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <Item label="Pickup">{[d.pickupArea, d.pickupDirections, d.pickupPhone].filter(Boolean).join(" · ") || "— not booked yet"}</Item>
              <Item label="Drop-off">{[d.dropoffArea, d.dropoffDirections, d.dropoffPhone].filter(Boolean).join(" · ")}</Item>
              <Item label="Chowdeck">
                {d.reference ? <span className="font-mono">{d.reference}</span> : "—"}
                {d.chowdeckId && <span className="text-muted-foreground"> · id {d.chowdeckId}</span>} · attempt {d.attempt}
                {d.trackingUrl && (
                  <>
                    {" · "}
                    <a href={d.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline-offset-2 hover:underline">
                      tracking
                    </a>
                  </>
                )}
              </Item>
              <Item label="Rider money">
                buyer paid {formatKobo(d.chargedKobo)} · Chowdeck {formatKobo(d.costKobo)}
                {d.refundedKobo > 0 && ` · refunded ${formatKobo(d.refundedKobo)}`}
                {d.sellerPenaltyKobo > 0 && ` · seller penalty ${formatKobo(d.sellerPenaltyKobo)}`}
                {d.buyerPaidKobo > 0 && ` · buyer redelivery ${formatKobo(d.buyerPaidKobo)}`}
                {d.costKobo > 0 && <span className={cn(drift > 0 ? "text-destructive" : "text-primary")}> · {drift > 0 ? `absorbed ${formatKobo(drift)}` : `kept ${formatKobo(-drift)}`}</span>}
              </Item>
              <Item label="Orders">
                {orders.map((o) => (
                  <span key={o.id} className="mr-2">
                    {formatKobo(o.amountKobo)} <span className="text-muted-foreground">({o.status})</span>
                  </span>
                ))}{" "}
                <Link href="/admin/orders?status=paid" className="text-primary underline-offset-2 hover:underline">
                  decide
                </Link>
              </Item>
              <Item label="Timeline">
                {[d.requestedAt && "booked", d.pickedUpAt && "picked up", d.deliveredAt && "delivered", d.failedAt && "failed", d.cancelledAt && "cancelled"].filter(Boolean).join(" → ") || "not booked"}
                {d.lastSyncedAt && (
                  <span className="text-muted-foreground">
                    {" "}
                    · last checked <TimeAgo date={d.lastSyncedAt} />
                  </span>
                )}
              </Item>
            </dl>

            {(d.statusNote || d.fault) && (
              <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs">
                {d.fault && <span className="font-semibold">Fault: {d.fault}. </span>}
                {d.faultNote ?? d.statusNote}
              </p>
            )}
            {redeliveryOverdue && <p className="mt-2 rounded-lg bg-destructive/8 px-3 py-2 text-xs text-destructive">The buyer didn&apos;t pay for a redelivery in time. Decide on Orders &amp; disputes (&quot;Refund item only&quot; keeps the delivery fee).</p>}
            {d.status === "failed" && !d.pickedUpAt && <p className="mt-2 rounded-lg bg-warning-tint px-3 py-2 text-xs text-warning">Failed before pickup: the seller can book another rider ({sellerPaysRebook(d) ? "cost off their payout" : "free: no seller fault, CampusCycle pays"}) or cancel.</p>}

            <div className="mt-3">
              <DeliveryControls deliveryId={d.id} canRefresh={Boolean(d.reference) && (ACTIVE_STATUSES.includes(d.status) || d.status === "failed")} canCancel={!d.pickedUpAt && (d.status === "requested" || d.status === "awaiting_pickup")} fault={d.fault} />
            </div>

            {events.length > 0 && (
              <details className="mt-3 text-xs">
                <summary className="cursor-pointer text-muted-foreground">{events.length} event{events.length === 1 ? "" : "s"} from Chowdeck</summary>
                <ul className="mt-2 space-y-1">
                  {events.map((e) => (
                    <li key={e.id} className="flex flex-wrap justify-between gap-2 border-t border-border pt-1">
                      <span>
                        <span className="font-mono">{e.source}</span> · {e.category ?? "—"} · status {e.status ?? "—"}
                        {e.error && <span className="text-destructive"> · not applied: {e.error}</span>}
                      </span>
                      <TimeAgo date={e.receivedAt} />
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}

async function Strikes() {
  const leaders = await getStrikeLeaders();
  return (
    <section className="mt-4 rounded-xl border border-border bg-card p-4 shadow-card">
      <p className="text-sm text-muted-foreground">
        A strike is a delivery that failed or was cancelled because of that user (set automatically, changeable per delivery). Admins are alerted at {STRIKE_ALERT_AT} in {STRIKE_WINDOW_DAYS} days. Suspend repeat offenders from{" "}
        <Link href="/admin/users" className="font-medium text-primary underline-offset-2 hover:underline">
          Users
        </Link>
        .
      </p>
      {leaders.length === 0 ? (
        <p className="mt-4 text-center text-sm text-muted-foreground">No strikes in the last {STRIKE_WINDOW_DAYS} days.</p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1.5 font-medium">User</th>
              <th className="py-1.5 font-medium">As seller</th>
              <th className="py-1.5 font-medium">As buyer</th>
              <th className="py-1.5 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {leaders.map((u) => (
              <tr key={u.id} className="border-t border-border">
                <td className="py-2">
                  <Link href={`/admin/users?q=${encodeURIComponent(u.email)}`} className="font-medium hover:underline">
                    {u.name}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{u.email}</span>
                </td>
                <td className={cn("py-2 tabular", u.asSeller >= STRIKE_ALERT_AT && "font-semibold text-destructive")}>{u.asSeller}</td>
                <td className={cn("py-2 tabular", u.asBuyer >= STRIKE_ALERT_AT && "font-semibold text-destructive")}>{u.asBuyer}</td>
                <td className="py-2 text-xs">{u.banned ? "suspended" : "active"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

async function Log({ configured }: { configured: boolean }) {
  const [unapplied, history] = await Promise.all([getUnappliedEvents(), configured ? getWalletHistory(30).catch(() => null) : Promise.resolve(null)]);
  // Match Chowdeck's wallet history to our deliveries (by our reference or Chowdeck's id).
  const refs = (history ?? []).map((h) => h.reference).filter((r): r is string => Boolean(r));
  const known = refs.length ? await db.select({ reference: deliveries.reference, chowdeckId: deliveries.chowdeckId }).from(deliveries).where(inArray(deliveries.reference, refs)) : [];
  const knownRefs = new Set(known.map((k) => k.reference));

  return (
    <div className="mt-4 space-y-4">
      <section className="rounded-xl border border-border bg-card p-4 shadow-card">
        <p className="text-sm font-semibold">Webhooks that couldn&apos;t be applied</p>
        <p className="text-xs text-muted-foreground">Chowdeck doesn&apos;t document its delivery events, so anything unexpected lands here with its raw payload. The cron sync still keeps deliveries up to date.</p>
        {unapplied.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">None.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-xs">
            {unapplied.map((e) => (
              <li key={e.id} className="rounded-lg border border-border p-2">
                <p>
                  {e.category ?? "—"} · {e.reference ?? "no reference"} · status {e.status ?? "—"} · <TimeAgo date={e.receivedAt} />
                </p>
                <p className="text-destructive">{e.error}</p>
                <pre className="mt-1 max-h-40 overflow-auto rounded bg-muted p-2 text-[0.6875rem]">{JSON.stringify(e.payload, null, 2)}</pre>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-4 shadow-card">
        <p className="text-sm font-semibold">Chowdeck wallet history (30 days)</p>
        <p className="text-xs text-muted-foreground">Each charge and refund, matched to a CampusCycle delivery where the reference is ours.</p>
        {history === null ? (
          <p className="mt-3 text-sm text-muted-foreground">{configured ? "Couldn't load the history from Chowdeck." : "Chowdeck isn't configured."}</p>
        ) : history.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No wallet activity.</p>
        ) : (
          <table className="mt-3 w-full text-xs">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-1.5 font-medium">When</th>
                <th className="py-1.5 font-medium">What</th>
                <th className="py-1.5 font-medium">Amount</th>
                <th className="py-1.5 font-medium">Balance</th>
                <th className="py-1.5 font-medium">Matched</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={String(h.id)} className="border-t border-border">
                  <td className="py-1.5">
                    <TimeAgo date={h.created_at} />
                  </td>
                  <td className="py-1.5">
                    {h.category ?? "—"}
                    {h.reason && <span className="text-muted-foreground"> · {h.reason}</span>}
                  </td>
                  <td className={cn("py-1.5 tabular", h.difference < 0 ? "text-destructive" : "text-primary")}>{formatKobo(h.difference)}</td>
                  <td className="py-1.5 tabular">{formatKobo(h.balance)}</td>
                  <td className="py-1.5">{h.reference ? (knownRefs.has(h.reference) ? <span className="font-mono">{h.reference}</span> : <span className="text-muted-foreground">not ours / top-up</span>) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
