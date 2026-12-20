import Link from "next/link";
import { ChevronDown, UserRound, Users } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { getSignups } from "@/features/admin/queries";
import { verificationMethodLabel } from "@/features/profile/schemas";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { DeleteUserButton } from "../delete-user-button";
import { PrivatePhoto, WhatsAppLink } from "../private-photo";

export const metadata = { title: "Sign-ups" };

const TZ = "Africa/Lagos";
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }); // 2026-12-16
const dayLabel = new Intl.DateTimeFormat("en-NG", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" });
const timeLabel = new Intl.DateTimeFormat("en-NG", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

const statusStyles = {
  verified: "bg-brand-tint text-accent-foreground",
  pending: "bg-warning-tint text-warning",
  rejected: "bg-destructive/10 text-destructive",
  unverified: "bg-muted text-muted-foreground",
} as const;

export default async function SignupsPage() {
  const admin = await requireAdmin();
  const signups = await getSignups();

  // Group by calendar day (Lagos time), newest day first.
  const groups = new Map<string, typeof signups>();
  for (const s of signups) {
    const key = dayKey.format(s.createdAt);
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const today = dayKey.format(new Date());

  return (
    <>
      <h1 className="text-2xl font-semibold">Sign-ups</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Everyone who created an account, grouped by date. Tap a day to see names, WhatsApp numbers, face photos and how
        they chose to verify.
      </p>

      {signups.length === 0 ? (
        <EmptyState className="mt-6" icon={Users} title="No sign-ups yet" description="New accounts will appear here." />
      ) : (
        <div className="mt-6 space-y-3">
          {[...groups.entries()].map(([key, people], index) => (
            <details
              key={key}
              open={index === 0}
              className="group overflow-hidden rounded-xl border border-border bg-card shadow-card"
            >
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 select-none hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    {key === today ? "Today" : dayLabel.format(people[0].createdAt)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {people.filter((p) => p.verificationStatus === "pending").length} waiting for review ·{" "}
                    {people.filter((p) => p.verificationStatus === "verified").length} verified
                  </span>
                </span>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-sm font-semibold text-primary tabular">
                  {people.length}
                </span>
                <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>

              <ul className="divide-y divide-border border-t border-border">
                {people.map((p) => (
                  <li key={p.id} className="flex gap-3 p-4 sm:gap-4">
                    <div className="w-16 shrink-0 sm:w-20">
                      {p.faceUrl ? (
                        <PrivatePhoto url={p.faceUrl} label="Face" />
                      ) : (
                        <div className="flex aspect-square items-center justify-center rounded-lg bg-muted text-muted-foreground">
                          <UserRound className="size-6" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="font-semibold">{p.name}</p>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-medium capitalize",
                            statusStyles[p.verificationStatus ?? "unverified"]
                          )}
                        >
                          {p.verificationStatus ?? "unverified"}
                        </span>
                        <span className="text-xs text-muted-foreground">{timeLabel.format(p.createdAt)}</span>
                      </div>
                      <p className="truncate text-sm text-muted-foreground">
                        {p.email}
                        {!p.emailVerified && <span className="ml-1 text-xs text-warning">(email not confirmed)</span>}
                      </p>
                      <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
                        <div>
                          <dt className="text-xs text-muted-foreground">WhatsApp</dt>
                          <dd>{p.whatsappNumber || p.phone ? <WhatsAppLink number={(p.whatsappNumber || p.phone)!} /> : "—"}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Verification method</dt>
                          <dd className="font-medium">{p.method ? verificationMethodLabel(p.method) : "Not submitted yet"}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Department</dt>
                          <dd className="font-medium">{p.department || "—"}</dd>
                        </div>
                        <div className="sm:col-span-3">
                          <dt className="text-xs text-muted-foreground">Address</dt>
                          <dd className="font-medium">{p.address || "—"}</dd>
                        </div>
                      </dl>
                      {p.requestStatus === "pending" && (
                        <Link href="/admin/verifications" className="mt-2 inline-block text-sm font-medium text-primary hover:underline">
                          Review documents →
                        </Link>
                      )}
                      {p.role === "user" && p.id !== admin.id && (
                        <div className="mt-3">
                          <DeleteUserButton userId={p.id} name={p.name} />
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </>
  );
}
