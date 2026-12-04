import Link from "next/link";
import { TimeAgo } from "@/components/shared/time-ago";
import { getReports } from "@/features/admin/manage-queries";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { ReportControls } from "../admin-controls";

export const metadata = { title: "Reports" };

export default async function AdminReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireAdmin();
  const params = await searchParams;
  const view = params.view === "closed" ? "closed" : "open";
  const rows = await getReports(view);

  return (
    <>
      <h1 className="text-2xl font-semibold">Reports</h1>
      <nav className="mt-4 flex gap-1.5">
        {(["open", "closed"] as const).map((v) => (
          <Link key={v} href={`/admin/reports?view=${v}`} className={cn("inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium capitalize", view === v ? "border-primary bg-brand-tint text-accent-foreground" : "border-border hover:bg-muted")}>
            {v}
          </Link>
        ))}
      </nav>
      <ul className="mt-4 space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="rounded-xl border border-border bg-card p-4 shadow-card">
            <p className="text-sm font-semibold capitalize">{r.reason.replace("_", " ")}</p>
            <p className="text-xs text-muted-foreground">
              By {r.reporterName ?? "deleted user"} · about {r.reportedName ?? "unknown user"}
              {r.productTitle && (
                <>
                  {" · "}
                  <Link href={`/listings/${r.productId}`} className="text-primary hover:underline">
                    {r.productTitle}
                  </Link>{" "}
                  ({r.productStatus})
                </>
              )}{" "}
              · <TimeAgo date={r.createdAt} />
            </p>
            {r.details && <p className="mt-2 text-sm whitespace-pre-line">{r.details}</p>}
            {r.resolutionNote && <p className="mt-2 text-xs text-muted-foreground">Outcome ({r.status}): {r.resolutionNote}</p>}
            {view === "open" && (
              <div className="mt-3">
                <ReportControls id={r.id} hasListing={Boolean(r.productId && r.productStatus !== "removed")} />
              </div>
            )}
          </li>
        ))}
        {rows.length === 0 && <li className="rounded-xl border border-dashed border-input p-8 text-center text-sm text-muted-foreground">No {view} reports.</li>}
      </ul>
    </>
  );
}
