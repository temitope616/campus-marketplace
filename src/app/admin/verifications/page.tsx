import { BadgeCheck, ExternalLink } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { TimeAgo } from "@/components/shared/time-ago";
import { getPendingVerifications } from "@/features/admin/queries";
import { documentTypeLabels } from "@/features/profile/schemas";
import { requireAdmin } from "@/lib/session";
import { ReviewActions } from "../review-actions";

export const metadata = { title: "Verifications" };

export default async function VerificationsPage() {
  await requireAdmin();
  const requests = await getPendingVerifications();

  return (
    <>
      <h1 className="text-2xl font-semibold">Student verifications</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Check the name and matric number on the document match what the student entered. Documents are deleted after your decision.
      </p>

      {requests.length === 0 ? (
        <EmptyState className="mt-6" icon={BadgeCheck} title="All caught up" description="No students are waiting for verification." />
      ) : (
        <ul className="mt-6 space-y-4">
          {requests.map((r) => (
            <li key={r.id} className="grid gap-4 rounded-xl border border-border bg-card p-4 shadow-card sm:grid-cols-[220px_minmax(0,1fr)] sm:p-5">
              {r.documentUrl ? (
                <a href={r.documentUrl} target="_blank" rel="noopener noreferrer" className="group relative block aspect-[4/3] overflow-hidden rounded-lg border border-border bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element -- signed, expiring private URL */}
                  <img src={r.documentUrl} alt={`${documentTypeLabels[r.documentType]} for ${r.userName}`} className="size-full object-cover" />
                  <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded bg-foreground/80 px-1.5 py-0.5 text-xs text-background">
                    Open <ExternalLink className="size-3" />
                  </span>
                </a>
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center rounded-lg bg-muted p-3 text-center text-xs text-muted-foreground">
                  Document preview needs Cloudinary keys
                </div>
              )}
              <div className="flex min-w-0 flex-col">
                <p className="font-semibold">{r.userName}</p>
                <p className="truncate text-sm text-muted-foreground">{r.userEmail}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Matric number</dt>
                    <dd className="font-mono font-medium">{r.matricNumber}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Document</dt>
                    <dd className="font-medium">{documentTypeLabels[r.documentType]}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Department</dt>
                    <dd className="font-medium">{r.department || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Submitted</dt>
                    <dd className="font-medium">
                      <TimeAgo date={r.createdAt} />
                    </dd>
                  </div>
                </dl>
                <div className="mt-4 sm:mt-auto sm:pt-4">
                  <ReviewActions kind="verification" id={r.id} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
