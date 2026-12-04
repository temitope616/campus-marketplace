import { TimeAgo } from "@/components/shared/time-ago";
import { getAuditLog } from "@/features/admin/manage-queries";
import { requireAdmin } from "@/lib/session";

export const metadata = { title: "Audit log" };

export default async function AuditLogPage() {
  await requireAdmin();
  const rows = await getAuditLog();
  return (
    <>
      <h1 className="text-2xl font-semibold">Audit log</h1>
      <p className="mt-1 text-sm text-muted-foreground">Every admin action, permanently recorded. Entries can&apos;t be edited or deleted — the database blocks it.</p>
      <ul className="mt-6 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-card">
        {rows.map((r) => (
          <li key={r.id} className="p-4 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p>
                <span className="font-mono text-xs font-semibold">{r.action}</span> <span className="text-muted-foreground">by {r.actorEmail}</span>
              </p>
              <TimeAgo date={r.createdAt} className="text-xs text-muted-foreground" />
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {r.targetTable} · {r.targetId}
              {r.reason ? ` · “${r.reason}”` : ""}
            </p>
            {r.after != null && (
              <details className="mt-1">
                <summary className="cursor-pointer text-xs text-muted-foreground">Details</summary>
                <pre className="mt-1 overflow-x-auto rounded-md bg-muted p-2 text-[0.6875rem]">{JSON.stringify({ before: r.before, after: r.after }, null, 2)}</pre>
              </details>
            )}
          </li>
        ))}
        {rows.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">No admin actions yet.</li>}
      </ul>
    </>
  );
}
