import Form from "next/form";
import { Search } from "lucide-react";
import { searchUsers } from "@/features/admin/manage-queries";
import { getStrikeCounts } from "@/features/delivery/queries";
import { STRIKE_ALERT_AT, STRIKE_WINDOW_DAYS } from "@/lib/delivery-rules";
import { formatDate } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { requireAdmin } from "@/lib/session";
import { cn } from "@/lib/utils";
import { UserControls } from "../admin-controls";
import { DeleteUserButton } from "../delete-user-button";
import { WhatsAppLink } from "../private-photo";

export const metadata = { title: "Users" };

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const users = await searchUsers(q);
  const strikes = await getStrikeCounts(users.map((u) => u.id));

  return (
    <>
      <h1 className="text-2xl font-semibold">Users</h1>
      <p className="mt-1 text-sm text-muted-foreground">Everyone who has signed up, newest first, with the details they gave. {users.length} shown.</p>
      <Form action="/admin/users" className="relative mt-4 max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input name="q" defaultValue={q} placeholder="Search name, email, WhatsApp or matric" aria-label="Search users" className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15" />
      </Form>
      <ul className="mt-4 space-y-3">
        {users.map((u) => {
          const suspended = u.banned && (!u.banExpires || u.banExpires > new Date());
          const st = strikes.get(u.id);
          const strikeTotal = (st?.asSeller ?? 0) + (st?.asBuyer ?? 0);
          return (
            <li key={u.id} className="rounded-xl border border-border bg-card p-4 shadow-card">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                {u.faceUrl ? (
                  <a href={u.faceUrl} target="_blank" rel="noopener noreferrer" className="shrink-0" aria-label={`Open ${u.name}'s sign-up face photo`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed, expiring private URL */}
                    <img src={u.faceUrl} alt="" loading="lazy" className="size-14 rounded-full border border-border object-cover" />
                  </a>
                ) : (
                  <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-muted text-lg font-semibold text-muted-foreground">{u.name.slice(0, 1).toUpperCase()}</span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {u.name}
                    {u.role !== "user" && <span className="rounded bg-brand-tint px-1.5 py-0.5 text-[0.6875rem] font-semibold text-accent-foreground">{u.role.replace("_", " ")}</span>}
                    {u.verification === "verified" && <span className="rounded bg-brand-tint px-1.5 py-0.5 text-[0.6875rem] font-semibold text-accent-foreground">verified student</span>}
                    {u.verification === "pending" && <span className="rounded bg-warning-tint px-1.5 py-0.5 text-[0.6875rem] font-semibold text-warning">verification waiting</span>}
                    {suspended && <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-destructive">{u.banExpires ? `suspended until ${formatDate(u.banExpires)}` : "banned"}</span>}
                    {strikeTotal > 0 && (
                      <span
                        title={`Delivery strikes in the last ${STRIKE_WINDOW_DAYS} days`}
                        className={cn("rounded px-1.5 py-0.5 text-[0.6875rem] font-semibold", strikeTotal >= STRIKE_ALERT_AT ? "bg-destructive/10 text-destructive" : "bg-warning-tint text-warning")}
                      >
                        {strikeTotal} delivery strike{strikeTotal === 1 ? "" : "s"} ({st?.asSeller ?? 0} as seller, {st?.asBuyer ?? 0} as buyer)
                      </span>
                    )}
                    {!u.emailVerified && <span className="rounded bg-muted px-1.5 py-0.5 text-[0.6875rem] font-semibold text-muted-foreground">email not confirmed</span>}
                  </p>
                  <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                    <Item label="Email">{u.email}</Item>
                    <Item label="WhatsApp">{u.whatsapp ? <WhatsAppLink number={u.whatsapp} /> : "—"}</Item>
                    <Item label="Address">{u.address || "— not added yet"}</Item>
                    <Item label="Department">
                      {u.department || "—"} · <span className="capitalize">{u.studentStatus ?? "—"}</span>
                    </Item>
                    <Item label="Matric">{u.matricNumber ? <span className="font-mono">{u.matricNumber}</span> : "— not verified"}</Item>
                    <Item label="Activity">
                      Joined {formatDate(u.createdAt)} · {u.listings} listings · wallet {formatKobo(u.balance)}
                    </Item>
                  </dl>
                  {suspended && u.banReason && <p className="mt-1 text-xs text-destructive">Reason: {u.banReason}</p>}
                </div>
                {u.id !== admin.id && (
                  <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
                    <UserControls userId={u.id} banned={Boolean(suspended)} />
                    {u.role === "user" && <DeleteUserButton userId={u.id} name={u.name} />}
                  </div>
                )}
              </div>
            </li>
          );
        })}
        {users.length === 0 && <li className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">No users found.</li>}
      </ul>
    </>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 gap-2">
      <dt className="w-24 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}
