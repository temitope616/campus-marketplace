import { BadgeCheck } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { TimeAgo } from "@/components/shared/time-ago";
import { getPendingVerifications } from "@/features/admin/queries";
import { verificationMethodLabel } from "@/features/profile/schemas";
import { PrivatePhoto, WhatsAppLink } from "../private-photo";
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
        Check the name and matric number match what the student entered. For Method 1, compare the face on the ID card with the selfie and the face photo from sign-up. Documents are deleted after your decision.
      </p>

      {requests.length === 0 ? (
        <EmptyState className="mt-6" icon={BadgeCheck} title="All caught up" description="No students are waiting for verification." />
      ) : (
        <ul className="mt-6 space-y-4">
          {requests.map((r) => (
            <li key={r.id} className="grid gap-4 rounded-xl border border-border bg-card p-4 shadow-card sm:grid-cols-[220px_minmax(0,1fr)] sm:p-5">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-1">
                <PrivatePhoto url={r.documentUrl} label={r.documentType === "id_card" ? "ID card front" : "Document"} />
                {r.documentType === "id_card" && <PrivatePhoto url={r.selfieUrl} label="Selfie" />}
                <PrivatePhoto url={r.signupSelfieUrl} label="Face at sign-up" />
              </div>
              <div className="flex min-w-0 flex-col">
                <p className="font-semibold">{r.userName}</p>
                <p className="truncate text-sm text-muted-foreground">{r.userEmail}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Matric number</dt>
                    <dd className="font-mono font-medium">{r.matricNumber}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Method</dt>
                    <dd className="font-medium">{verificationMethodLabel(r.documentType)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">WhatsApp</dt>
                    <dd className="font-medium">{r.whatsappNumber ? <WhatsAppLink number={r.whatsappNumber} /> : "—"}</dd>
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
