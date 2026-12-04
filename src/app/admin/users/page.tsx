import Form from "next/form";
import { Search } from "lucide-react";
import { searchUsers } from "@/features/admin/manage-queries";
import { formatDate } from "@/lib/format";
import { formatKobo } from "@/lib/money";
import { requireAdmin } from "@/lib/session";
import { UserControls } from "../admin-controls";

export const metadata = { title: "Users" };

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const admin = await requireAdmin();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const users = await searchUsers(q);

  return (
    <>
      <h1 className="text-2xl font-semibold">Users</h1>
      <Form action="/admin/users" className="relative mt-4 max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input name="q" defaultValue={q} placeholder="Search name or email" aria-label="Search users" className="h-10 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15" />
      </Form>
      <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-card">
        {users.map((u) => {
          const suspended = u.banned && (!u.banExpires || u.banExpires > new Date());
          return (
            <li key={u.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {u.name}
                  {u.role !== "user" && <span className="rounded bg-brand-tint px-1.5 py-0.5 text-[0.6875rem] font-semibold text-accent-foreground">{u.role.replace("_", " ")}</span>}
                  {u.verification === "verified" && <span className="rounded bg-brand-tint px-1.5 py-0.5 text-[0.6875rem] font-semibold text-accent-foreground">verified student</span>}
                  {suspended && <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-destructive">{u.banExpires ? `suspended until ${formatDate(u.banExpires)}` : "banned"}</span>}
                  {!u.emailVerified && <span className="rounded bg-muted px-1.5 py-0.5 text-[0.6875rem] font-semibold text-muted-foreground">email not confirmed</span>}
                </p>
                <p className="truncate text-sm text-muted-foreground">{u.email}</p>
                <p className="text-xs text-muted-foreground">
                  Joined {formatDate(u.createdAt)} · {u.listings} listings · wallet {formatKobo(u.balance)}
                  {suspended && u.banReason ? ` · reason: ${u.banReason}` : ""}
                </p>
              </div>
              {u.id !== admin.id && <UserControls userId={u.id} banned={Boolean(suspended)} />}
            </li>
          );
        })}
        {users.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">No users found.</li>}
      </ul>
    </>
  );
}
