import Link from "next/link";
import { ArrowRight, BadgeCheck, ClipboardList } from "lucide-react";
import { getAdminCounts } from "@/features/admin/queries";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const admin = await requireAdmin();
  const c = await getAdminCounts();

  const stats = [
    { label: "Registered users", value: c.users },
    { label: "Verified students", value: c.verified },
    { label: "Live listings", value: c.activeListings },
    { label: "Sold", value: c.soldListings },
  ];

  return (
    <>
      <h1 className="text-2xl font-semibold">Hello, {admin.name.split(" ")[0]}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Here&apos;s what needs your attention.</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <QueueCard href="/admin/verifications" icon={BadgeCheck} label="Student verifications waiting" count={c.pendingVerifications} />
        <QueueCard href="/admin/listings" icon={ClipboardList} label="Listings waiting for review" count={c.pendingListings} />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-border bg-card p-4 shadow-card">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular">{s.value.toLocaleString("en-NG")}</p>
          </div>
        ))}
      </div>
      <p className="mt-6 text-sm text-muted-foreground">
        Open reports: <span className="font-medium text-foreground">{c.openReports}</span>. Full user management, reports, settings and
        analytics arrive in the admin phase.
      </p>
    </>
  );
}

function QueueCard({ href, icon: Icon, label, count }: { href: string; icon: React.ComponentType<{ className?: string }>; label: string; count: number }) {
  return (
    <Link href={href} className="group flex items-center gap-4 rounded-xl border border-border bg-card p-5 shadow-card transition-colors hover:border-primary/40">
      <span className={`flex size-11 items-center justify-center rounded-full ${count > 0 ? "bg-warning-tint text-warning" : "bg-brand-tint text-primary"}`}>
        <Icon className="size-5" />
      </span>
      <div className="flex-1">
        <p className="text-2xl font-semibold tabular">{count}</p>
        <p className="text-sm text-muted-foreground">{label}</p>
      </div>
      <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
