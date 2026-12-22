import Link from "next/link";
import { TimeAgo } from "@/components/shared/time-ago";
import { getAllOrders } from "@/features/orders/queries";
import { releaseDueOrders } from "@/features/orders/service";
import { formatKobo } from "@/lib/money";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { DisputeControls } from "../admin-controls";

export const metadata = { title: "Orders & disputes" };

const tabs = [
  { key: "disputed", label: "Disputes" },
  { key: "paid", label: "Payment held" },
  { key: "completed", label: "Completed" },
  { key: "refunded", label: "Refunded" },
];

export default async function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdmin();
  await releaseDueOrders();
  const params = await searchParams;
  const status = tabs.some((t) => t.key === params.status) ? (params.status as string) : "disputed";
  const orders = await getAllOrders(status);

  return (
    <>
      <h1 className="text-2xl font-semibold">Orders &amp; disputes</h1>
      <nav className="mt-4 flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <Link key={t.key} href={`/admin/orders?status=${t.key}`} className={cn("inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium", status === t.key ? "border-primary bg-brand-tint text-accent-foreground" : "border-border hover:bg-muted")}>
            {t.label}
          </Link>
        ))}
      </nav>
      <ul className="mt-4 space-y-3">
        {orders.map((o) => (
          <li key={o.id} className="rounded-xl border border-border bg-card p-4 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium">{o.productTitle ?? "Deleted listing"}</p>
                <p className="text-xs text-muted-foreground">
                  Buyer {o.buyerName} ({o.buyerEmail}) · Seller {o.sellerName} ({o.sellerEmail}) · <TimeAgo date={o.createdAt} />
                </p>
              </div>
              <p className="text-right text-sm">
                <span className="font-semibold tabular">{formatKobo(o.amountKobo)}</span>
                <span className="block text-xs text-muted-foreground">
                  fee {formatKobo(o.commissionKobo + o.deliveryEarningKobo)} · {o.deliveryMethod === "meetup" ? "meetup" : "Chowdeck"}
                  {o.delivery?.status && (
                    <>
                      {" · "}
                      <Link href="/admin/deliveries?tab=active" className="underline-offset-2 hover:underline">
                        delivery {o.delivery.status.replace("_", " ")}
                      </Link>
                    </>
                  )}
                </span>
              </p>
            </div>
            {o.disputeReason && <p className="mt-2 rounded-lg bg-destructive/8 px-3 py-2 text-sm text-destructive">Buyer says: {o.disputeReason}</p>}
            {o.resolutionNote && <p className="mt-2 text-xs text-muted-foreground">Note: {o.resolutionNote}</p>}
            {(o.status === "disputed" || o.status === "paid") && (
              <div className="mt-3">
                <DisputeControls orderId={o.id} hasDeliveryFee={o.deliveryMethod === "chowdeck_relay" && o.deliveryBaseKobo + o.deliveryEarningKobo > 0} />
              </div>
            )}
          </li>
        ))}
        {orders.length === 0 && <li className="rounded-xl border border-dashed border-input p-8 text-center text-sm text-muted-foreground">Nothing here.</li>}
      </ul>
    </>
  );
}
