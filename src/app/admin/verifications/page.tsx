import Form from "next/form";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  Clock,
  GraduationCap,
  Hash,
  History,
  Mail,
  MapPin,
  Search,
  ShieldCheck,
  UserRound,
  XCircle,
} from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { TimeAgo } from "@/components/shared/time-ago";
import { getVerificationQueue, getVerificationStats, type VerificationRow, type VerificationTab } from "@/features/admin/queries";
import { verificationMethodLabel } from "@/features/profile/schemas";
import { formatDate } from "@/lib/format";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { WhatsAppLink } from "../private-photo";
import { DecisionBar } from "./decision-bar";
import { PhotoViewer } from "./photo-viewer";

export const metadata = { title: "Verifications" };

const tabs: { key: VerificationTab; label: string }[] = [
  { key: "pending", label: "Waiting" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

function href(tab: VerificationTab, q: string, id?: string) {
  const p = new URLSearchParams();
  if (tab !== "pending") p.set("tab", tab);
  if (q) p.set("q", q);
  if (id) p.set("id", id);
  const s = p.toString();
  return `/admin/verifications${s ? `?${s}` : ""}`;
}

export default async function VerificationsPage({ searchParams }: PageProps<"/admin/verifications">) {
  await requireAdmin();
  const sp = await searchParams;
  const tab: VerificationTab = sp.tab === "approved" || sp.tab === "rejected" ? sp.tab : "pending";
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const pickedId = typeof sp.id === "string" ? sp.id : "";

  const [rows, stats] = await Promise.all([getVerificationQueue(tab, q), getVerificationStats()]);
  const index = Math.max(0, rows.findIndex((r) => r.id === pickedId));
  const selected = rows[index] as VerificationRow | undefined;
  const next = rows[index + 1] ?? rows[index - 1];
  const nextHref = next && next.id !== selected?.id ? href(tab, q, next.id) : href(tab, q);

  return (
    <>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Student verifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">Compare the LASU ID card with the live photo and the sign-up face, then approve or reject.</p>
        </div>
      </div>

      {/* At-a-glance numbers */}
      <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Clock} label="Waiting for you" value={stats.pending} tone={stats.pending > 0 ? "warn" : "muted"} />
        <Stat icon={BadgeCheck} label="Approved today" value={stats.approved_today} tone="good" />
        <Stat icon={XCircle} label="Rejected today" value={stats.rejected_today} tone="bad" />
        <Stat icon={ShieldCheck} label="Verified students" value={stats.verified} tone="muted" />
      </dl>

      {/* Tabs + search */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Verification status" className="inline-flex rounded-lg bg-muted p-1">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={href(t.key, q)}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
                tab === t.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t.label}
              {t.key === "pending" && stats.pending > 0 && (
                <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[0.6875rem] font-semibold text-primary-foreground tabular">{stats.pending}</span>
              )}
            </Link>
          ))}
        </nav>
        <Form action="/admin/verifications" className="relative w-full sm:max-w-xs">
          {tab !== "pending" && <input type="hidden" name="tab" value={tab} />}
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search name, email or matric"
            aria-label="Search verifications"
            className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
          />
        </Form>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          className="mt-6"
          icon={tab === "pending" ? BadgeCheck : History}
          title={q ? "No matches" : tab === "pending" ? "All caught up" : "Nothing here yet"}
          description={q ? `Nothing matches “${q}”.` : tab === "pending" ? "No students are waiting for verification." : `No ${tab} requests yet.`}
        />
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
          {/* Queue: on phones it's hidden once a request is opened */}
          <aside className={cn("min-w-0", pickedId && "hidden lg:block")}>
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              {rows.length} {rows.length === 1 ? "request" : "requests"}
              {tab === "pending" ? " · oldest first" : " · newest first"}
            </p>
            <ul className="space-y-1.5 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:pr-1">
              {rows.map((r, i) => (
                <li key={r.id}>
                  <Link
                    href={href(tab, q, r.id)}
                    scroll={false}
                    aria-current={selected?.id === r.id ? "true" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-2.5 transition-colors",
                      selected?.id === r.id ? "border-primary bg-brand-tint/60 ring-2 ring-primary/15" : "border-border bg-card hover:border-primary/40"
                    )}
                  >
                    <Avatar url={r.signupSelfieUrl} name={r.userName} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold">{r.userName}</span>
                        {r.matricTaken && <AlertTriangle className="size-3.5 shrink-0 text-destructive" aria-label="Matric already used" />}
                      </span>
                      <span className="block truncate font-mono text-xs text-muted-foreground">{r.matricNumber}</span>
                    </span>
                    <span className="shrink-0 text-right text-[0.6875rem] text-muted-foreground">
                      {tab === "pending" && <span className="block font-semibold text-foreground">#{i + 1}</span>}
                      <TimeAgo date={tab === "pending" ? r.createdAt : (r.reviewedAt ?? r.createdAt)} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>

          {/* Detail: on phones it only shows once a request is opened */}
          {selected && (
            <section className={cn("min-w-0", !pickedId && "hidden lg:block")} aria-label={`Verification for ${selected.userName}`}>
              <Link href={href(tab, q)} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground lg:hidden">
                <ArrowLeft className="size-4" /> All requests
              </Link>
              <Detail row={selected} position={index + 1} total={rows.length} nextHref={nextHref} />
            </section>
          )}
        </div>
      )}
    </>
  );
}

function Detail({ row: r, position, total, nextHref }: { row: VerificationRow; position: number; total: number; nextHref: string }) {
  const pending = r.status === "pending";
  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-4 sm:p-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">
            {pending ? `Request ${position} of ${total}` : r.status === "approved" ? "Approved" : "Rejected"} · {verificationMethodLabel(r.documentType)}
          </p>
          <h2 className="mt-0.5 truncate font-sans text-xl font-semibold tracking-normal">{r.userName}</h2>
          <p className="truncate text-sm text-muted-foreground">{r.userEmail}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {r.emailVerified ? <Pill tone="good">Email confirmed</Pill> : <Pill tone="muted">Email not confirmed</Pill>}
          {r.previousAttempts > 0 && <Pill tone="warn">{r.previousAttempts} earlier {r.previousAttempts === 1 ? "attempt" : "attempts"}</Pill>}
          {!pending && <Pill tone={r.status === "approved" ? "good" : "bad"}>{r.status}</Pill>}
        </div>
      </header>

      {r.matricTaken && pending && (
        <p className="flex items-start gap-2 border-b border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive sm:px-5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Another verified account already uses matric number {r.matricNumber}. This is very likely a duplicate or fake — reject it.
        </p>
      )}

      {/* Side-by-side comparison. Tap any photo to view it full screen. */}
      <div className="p-4 sm:p-5">
        <PhotoViewer
          photos={[
            { url: r.documentUrl, label: "LASU ID card (front)", wide: true, gone: !pending },
            { url: r.selfieUrl, label: "Live photo", gone: !pending },
            { url: r.signupSelfieUrl, label: "Face at sign-up" },
          ]}
        />
        {!pending && <p className="mt-2 text-xs text-muted-foreground">For privacy, the ID card and live photo are deleted once a decision is made.</p>}
      </div>

      <dl className="grid gap-x-6 gap-y-4 border-t border-border p-4 text-sm sm:grid-cols-2 sm:p-5">
        <Info icon={Hash} label="Matric number">
          <span className="font-mono text-base font-semibold tracking-wide">{r.matricNumber}</span>
        </Info>
        <Info icon={UserRound} label="WhatsApp">{r.whatsappNumber ? <WhatsAppLink number={r.whatsappNumber} /> : "—"}</Info>
        <Info icon={GraduationCap} label="Department · status">
          {r.department || "—"} · <span className="capitalize">{r.studentStatus ?? "—"}</span>
        </Info>
        <Info icon={MapPin} label="Address">{r.address || "—"}</Info>
        <Info icon={Clock} label="Submitted">
          <TimeAgo date={r.createdAt} /> <span className="text-muted-foreground">({formatDate(r.createdAt)})</span>
        </Info>
        <Info icon={CalendarClock} label="Account created">{formatDate(r.joinedAt)}</Info>
        {!pending && (
          <>
            <Info icon={Mail} label="Reviewed">
              {r.reviewedAt ? formatDate(r.reviewedAt) : "—"}
              {r.reviewerName ? ` by ${r.reviewerName}` : ""}
            </Info>
            {r.reviewNote && <Info icon={XCircle} label="Reason given">{r.reviewNote}</Info>}
          </>
        )}
      </dl>

      {pending && <DecisionBar id={r.id} nextHref={nextHref} />}
    </article>
  );
}

function Stat({ icon: Icon, label, value, tone }: { icon: React.ComponentType<{ className?: string }>; label: string; value: number; tone: "good" | "bad" | "warn" | "muted" }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 shadow-card">
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg",
          tone === "good" && "bg-brand-tint text-primary",
          tone === "bad" && "bg-destructive/10 text-destructive",
          tone === "warn" && "bg-amber-500/15 text-amber-700 dark:text-amber-400",
          tone === "muted" && "bg-muted text-muted-foreground"
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <dd className="text-xl font-semibold tabular">{value}</dd>
        <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      </div>
    </div>
  );
}

function Pill({ tone, children }: { tone: "good" | "bad" | "warn" | "muted"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold capitalize",
        tone === "good" && "bg-brand-tint text-accent-foreground",
        tone === "bad" && "bg-destructive/10 text-destructive",
        tone === "warn" && "bg-amber-500/15 text-amber-700 dark:text-amber-400",
        tone === "muted" && "bg-muted text-muted-foreground"
      )}
    >
      {children}
    </span>
  );
}

function Info({ icon: Icon, label, children }: { icon: React.ComponentType<{ className?: string }>; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 break-words font-medium">{children}</dd>
      </div>
    </div>
  );
}

function Avatar({ url, name }: { url: string | null; name: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- signed, expiring private URL
    <img src={url} alt="" loading="lazy" className="size-10 shrink-0 rounded-full border border-border object-cover" />
  ) : (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
