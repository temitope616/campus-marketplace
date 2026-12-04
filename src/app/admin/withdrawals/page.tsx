import { TimeAgo } from "@/components/shared/time-ago";
import { getWithdrawalsForAdmin } from "@/features/admin/manage-queries";
import { formatKobo } from "@/lib/money";
import { requireAdmin } from "@/lib/session";
import { WithdrawalControls } from "../admin-controls";

export const metadata = { title: "Withdrawals" };

export default async function AdminWithdrawalsPage() {
  await requireAdmin();
  const rows = await getWithdrawalsForAdmin();
  return (
    <>
      <h1 className="text-2xl font-semibold">Withdrawals</h1>
      <p className="mt-1 text-sm text-muted-foreground">Check the account name matches the user before approving. Approving sends a Paystack transfer.</p>
      <ul className="mt-6 space-y-3">
        {rows.map((w) => (
          <li key={w.id} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold tabular">{formatKobo(w.amountKobo)}</p>
              <p className="text-sm">
                {w.userName} <span className="text-muted-foreground">({w.userEmail})</span>
              </p>
              <p className="text-xs text-muted-foreground">
                To {w.accountName} · {w.bankName} {w.accountNumber} · <TimeAgo date={w.createdAt} />
              </p>
              {w.failureReason && <p className="text-xs text-destructive">{w.failureReason}</p>}
            </div>
            {w.status === "pending" ? <WithdrawalControls id={w.id} /> : <span className="text-sm font-medium capitalize text-muted-foreground">{w.status}</span>}
          </li>
        ))}
        {rows.length === 0 && <li className="rounded-xl border border-dashed border-input p-8 text-center text-sm text-muted-foreground">No withdrawals yet.</li>}
      </ul>
    </>
  );
}
