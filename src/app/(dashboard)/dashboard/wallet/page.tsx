import type { Metadata } from "next";
import { ArrowDownLeft, ArrowUpRight, Clock, Lock, ShieldCheck, Wallet } from "lucide-react";
import { PageHeader, SectionCard } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TimeAgo } from "@/components/shared/time-ago";
import { getWalletOverview } from "@/features/wallet/queries";
import { reconcilePendingDeposits } from "@/features/wallet/service";
import { readSettings } from "@/features/settings/queries";
import { formatKobo } from "@/lib/money";
import { isPaystackConfigured, isPaystackTestMode } from "@/lib/paystack";
import { hasPin } from "@/lib/pin";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { BankAccountForm, DepositConfirmer, DepositForm, WithdrawForm } from "./wallet-forms";

export const metadata: Metadata = { title: "Wallet" };

const withdrawalLabels = { pending: "Awaiting approval", processing: "Sending", success: "Sent", failed: "Failed (refunded)", rejected: "Rejected (refunded)" } as const;

export default async function WalletPage({ searchParams }: PageProps<"/dashboard/wallet">) {
  const user = await requireUser("/dashboard/wallet");
  // Credit any successful top-up whose webhook/redirect was missed, before showing the balance.
  if (isPaystackConfigured()) await reconcilePendingDeposits(user.id);
  const [params, wallet, settings] = await Promise.all([searchParams, getWalletOverview(user.id), readSettings()]);
  const reference = typeof params.reference === "string" ? params.reference : null;
  const configured = isPaystackConfigured();
  const pinSet = await hasPin(user.id);
  const testMode = isPaystackTestMode();

  return (
    <>
      <PageHeader title="Wallet" description="Top up to buy securely. Money from your sales lands here." />
      {reference && <DepositConfirmer reference={reference} />}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-panel p-5 text-white shadow-raised sm:col-span-1">
          <p className="flex items-center gap-1.5 text-sm text-white/70">
            <Wallet className="size-4" /> Available balance
          </p>
          <p className="mt-2 text-3xl font-semibold tabular">{formatKobo(wallet.balanceKobo)}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-card">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Lock className="size-4" /> In escrow (your purchases)
          </p>
          <p className="mt-2 text-2xl font-semibold tabular">{formatKobo(wallet.inEscrowKobo)}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5 shadow-card">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock className="size-4" /> Incoming from sales
          </p>
          <p className="mt-2 text-2xl font-semibold tabular">{formatKobo(wallet.incomingKobo)}</p>
          <p className="mt-1 text-xs text-muted-foreground">Released when buyers confirm delivery</p>
        </div>
      </div>

      {!configured && (
        <p className="mt-4 rounded-lg bg-warning-tint px-3.5 py-3 text-sm text-warning">
          Payments aren&apos;t switched on yet. The site owner needs to add Paystack keys.
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <SectionCard title="Top up" description="Pay with card, bank transfer or USSD through Paystack.">
          <DepositForm disabled={!configured} />
        </SectionCard>
        <SectionCard title="Withdraw to bank" description={`Minimum ${formatKobo(settings.minWithdrawalKobo)}.`}>
          {wallet.payout ? (
            <div className="space-y-4">
              <div className="rounded-lg bg-muted px-3.5 py-3 text-sm">
                <p className="font-medium">{wallet.payout.accountName}</p>
                <p className="text-muted-foreground">
                  {wallet.payout.bankName} · {wallet.payout.accountNumber}
                </p>
              </div>
              <WithdrawForm disabled={!configured || wallet.balanceKobo < settings.minWithdrawalKobo} balanceKobo={wallet.balanceKobo} hasPin={pinSet} />
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Change bank account</summary>
                <div className="mt-3">
                  <BankAccountForm disabled={!configured} />
                </div>
              </details>
            </div>
          ) : (
            <BankAccountForm disabled={!configured} />
          )}
          {testMode && (
            <p className="mt-3 rounded-lg bg-warning-tint px-3 py-2 text-xs text-warning">
              Test mode: no real money moves. To test a withdrawal, save &quot;Paystack Test Bank&quot; with any 10-digit number. Withdrawals to it complete instantly (after admin approval if that setting is on).
            </p>
          )}
        </SectionCard>
      </div>

      <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
        When you buy, your money is held by CampusCycle and only released to the seller after you confirm you received the item.
      </p>

      {wallet.withdrawals.length > 0 && (
        <SectionCard title="Withdrawals" className="mt-6">
          <ul className="divide-y divide-border">
            {wallet.withdrawals.map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div>
                  <p className="font-medium tabular">{formatKobo(w.amountKobo)}</p>
                  <p className="text-xs text-muted-foreground">
                    {w.bankName} ••{w.accountNumber.slice(-4)} · <TimeAgo date={w.createdAt} />
                  </p>
                </div>
                <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", w.status === "success" ? "bg-brand-tint text-accent-foreground" : w.status === "failed" || w.status === "rejected" ? "bg-destructive/10 text-destructive" : "bg-warning-tint text-warning")}>
                  {withdrawalLabels[w.status]}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <SectionCard title="History" className="mt-6">
        {wallet.entries.length === 0 ? (
          <EmptyState className="border-0 py-6" icon={Wallet} title="No activity yet" description="Top-ups, purchases, sales and withdrawals will show here." />
        ) : (
          <ul className="divide-y divide-border">
            {wallet.entries.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2.5">
                <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", e.amountKobo > 0 ? "bg-brand-tint text-primary" : "bg-muted text-muted-foreground")}>
                  {e.amountKobo > 0 ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.description}</p>
                  <p className="text-xs text-muted-foreground">
                    <TimeAgo date={e.createdAt} /> · Balance {formatKobo(e.balanceAfterKobo)}
                  </p>
                </div>
                <p className={cn("text-sm font-semibold tabular", e.amountKobo > 0 ? "text-primary" : "")}>
                  {e.amountKobo > 0 ? "+" : "−"}
                  {formatKobo(Math.abs(e.amountKobo))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </>
  );
}
