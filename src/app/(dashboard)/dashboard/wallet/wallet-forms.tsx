"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ditherBurst } from "@/components/fx/dither-burst";
import { confirmDepositAction, getBanksAction, lookupAccountAction, requestWithdrawalAction, saveBankAccountAction, startDepositAction } from "@/features/wallet/actions";
import { depositProcessingFee, withdrawalTransferFee } from "@/lib/fees";
import { formatKobo, formatNaira } from "@/lib/money";

const input = "h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15";

function toNaira(v: string) {
  const n = Number(v.replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function DepositForm({ disabled }: { disabled: boolean }) {
  const [amount, setAmount] = useState("");
  const [pending, start] = useTransition();
  const naira = toNaira(amount);
  const fee = naira >= 100 ? depositProcessingFee(naira * 100) : 0;

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await startDepositAction(naira);
          if (res.ok) window.location.href = res.url;
          else toast.error(res.error);
        });
      }}
    >
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
        <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" placeholder="Amount" aria-label="Top-up amount" className={`${input} pl-7 tabular`} disabled={disabled} />
      </div>
      <div className="flex gap-2">
        {[2000, 5000, 10000, 20000].map((v) => (
          <button key={v} type="button" onClick={() => setAmount(String(v))} disabled={disabled} className="flex-1 rounded-lg bg-muted py-1.5 text-xs font-medium hover:bg-secondary disabled:opacity-50">
            {formatNaira(v)}
          </button>
        ))}
      </div>
      {naira >= 100 && (
        <p className="text-xs text-muted-foreground">
          Paystack processing fee {formatKobo(fee)} · you pay <span className="font-semibold text-foreground">{formatKobo(naira * 100 + fee)}</span>, wallet gets {formatNaira(naira)}
        </p>
      )}
      <Button type="submit" className="w-full" disabled={disabled || pending || naira < 100}>
        {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
        Continue to Paystack
      </Button>
    </form>
  );
}

export function DepositConfirmer({ reference }: { reference: string }) {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "done" | "failed" | "pending">("checking");
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    void confirmDepositAction(reference).then((res) => {
      if (!res.ok) {
        setState("pending");
        return;
      }
      if (res.status === "credited" || res.status === "already") {
        setState("done");
        if (res.status === "credited") ditherBurst();
        router.replace("/dashboard/wallet");
        router.refresh();
      } else setState(res.status === "failed" ? "failed" : "pending");
    });
  }, [reference, router]);

  const text = {
    checking: "Confirming your payment with Paystack…",
    done: "Payment confirmed — your wallet has been topped up.",
    failed: "The payment didn't go through. You weren't charged.",
    pending: "Your payment is still processing. It will appear here automatically once Paystack confirms it.",
  }[state];
  return (
    <p className={`mb-4 flex items-center gap-2 rounded-lg px-3.5 py-3 text-sm ${state === "failed" ? "bg-destructive/10 text-destructive" : "bg-brand-tint text-accent-foreground"}`}>
      {state === "checking" ? <Loader2 className="size-4 animate-spin" /> : <CircleCheck className="size-4" />}
      {text}
    </p>
  );
}

export function BankAccountForm({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [banks, setBanks] = useState<{ name: string; code: string }[]>([]);
  const [bank, setBank] = useState("");
  const [number, setNumber] = useState("");
  const [name, setName] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (disabled) return;
    void getBanksAction().then((res) => {
      if (res.ok) setBanks(res.banks);
    });
  }, [disabled]);

  useEffect(() => {
    if (number.length !== 10 || !bank) return;
    let cancelled = false;
    void lookupAccountAction(number, bank).then((res) => {
      if (!cancelled) setName(res.ok ? res.accountName : null);
      if (!res.ok && !cancelled) toast.error(res.error);
    });
    return () => {
      cancelled = true;
    };
  }, [number, bank]);

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveBankAccountAction({ accountNumber: number, bankCode: bank, bankName: banks.find((b) => b.code === bank)?.name ?? "" });
          if (res.ok) {
            toast.success(res.message);
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <select value={bank} onChange={(e) => { setBank(e.target.value); setName(null); }} className={input} disabled={disabled} aria-label="Bank">
        <option value="">{banks.length ? "Choose your bank" : "Loading banks…"}</option>
        {banks.map((b) => (
          <option key={`${b.code}-${b.name}`} value={b.code}>
            {b.name}
          </option>
        ))}
      </select>
      <input value={number} onChange={(e) => { setNumber(e.target.value.replace(/\D/g, "").slice(0, 10)); setName(null); }} inputMode="numeric" placeholder="10-digit account number" aria-label="Account number" className={`${input} tabular`} disabled={disabled} />
      {name && <p className="flex items-center gap-1.5 text-sm font-medium text-primary"><CircleCheck className="size-4" /> {name}</p>}
      <Button type="submit" variant="outline" className="w-full" disabled={disabled || pending || !name}>
        {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
        Save bank account
      </Button>
    </form>
  );
}

export function WithdrawForm({ disabled, balanceKobo }: { disabled: boolean; balanceKobo: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [pending, start] = useTransition();
  const naira = toNaira(amount);

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await requestWithdrawalAction(naira);
          if (res.ok) {
            toast.success(res.message);
            setAmount("");
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <div className="flex gap-2">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" placeholder="Amount" aria-label="Withdrawal amount" className={`${input} pl-7 tabular`} disabled={disabled} />
        </div>
        <Button type="button" variant="ghost" onClick={() => setAmount(String(Math.floor(balanceKobo / 100)))} disabled={disabled}>
          Max
        </Button>
      </div>
      {naira > 0 && (
        <p className="text-xs text-muted-foreground">
          Paystack transfer fee {formatKobo(withdrawalTransferFee(naira * 100))} · your bank gets{" "}
          <span className="font-semibold text-foreground">{formatKobo(Math.max(0, naira * 100 - withdrawalTransferFee(naira * 100)))}</span>. CampusCycle adds no fee.
        </p>
      )}
      <Button type="submit" className="w-full" disabled={disabled || pending || naira <= 0}>
        {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
        Withdraw
      </Button>
    </form>
  );
}
