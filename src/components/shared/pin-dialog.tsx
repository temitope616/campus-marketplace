"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createPinAction } from "@/features/wallet/pin-actions";

type SubmitResult = { ok: boolean; error?: string };

export const pinInputClass =
  "h-14 w-full rounded-xl border border-input bg-card text-center font-mono text-2xl tracking-[0.75em] outline-none focus:border-ring focus:ring-3 focus:ring-ring/15";

/** A masked 4-digit PIN field. */
export function PinField({ value, onChange, label, autoFocus, onComplete }: { value: string; onChange: (v: string) => void; label: string; autoFocus?: boolean; onComplete?: (v: string) => void }) {
  return (
    <input
      type="password"
      inputMode="numeric"
      autoComplete="off"
      maxLength={4}
      value={value}
      autoFocus={autoFocus}
      aria-label={label}
      placeholder="••••"
      onChange={(e) => {
        const v = e.target.value.replace(/\D/g, "").slice(0, 4);
        onChange(v);
        if (v.length === 4) onComplete?.(v);
      }}
      className={pinInputClass}
    />
  );
}

/**
 * Asks for the transaction PIN before money moves. If the user has no PIN yet,
 * it first lets them create one, then asks for it.
 */
export function PinDialog({
  open,
  onOpenChange,
  hasPin: initialHasPin,
  title,
  description,
  confirmLabel,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasPin: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onSubmit: (pin: string) => Promise<SubmitResult>;
}) {
  const [hasPin, setHasPin] = useState(initialHasPin);
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const busy = useRef(false);

  // Clear the fields each time the dialog closes.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setPin("");
      setConfirm("");
      setError(null);
    }
  }

  function submit(value = pin) {
    if (busy.current || value.length !== 4) return;
    busy.current = true;
    setError(null);
    start(async () => {
      try {
        const res = await onSubmit(value);
        if (!res.ok) {
          setError(res.error ?? "Something went wrong");
          setPin("");
        }
      } finally {
        busy.current = false;
      }
    });
  }

  function create() {
    setError(null);
    start(async () => {
      const res = await createPinAction(pin, confirm);
      if (res.ok) {
        toast.success("PIN created. Now enter it to continue.");
        setHasPin(true);
        setPin("");
        setConfirm("");
      } else setError(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-5 text-primary" />
            {hasPin ? title : "Create your transaction PIN"}
          </DialogTitle>
          <DialogDescription>
            {hasPin ? description : "You'll enter this 4-digit PIN every time you pay or withdraw. Don't share it with anyone, and don't use your bank PIN or 1234."}
          </DialogDescription>
        </DialogHeader>

        {hasPin ? (
          <div className="space-y-2">
            <PinField value={pin} onChange={setPin} label="Transaction PIN" autoFocus onComplete={(v) => submit(v)} />
            <p className="text-center text-xs text-muted-foreground">
              Forgot it?{" "}
              <Link href="/dashboard/settings#pin" className="font-medium text-primary underline-offset-2 hover:underline">
                Reset by email in Settings
              </Link>
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">New PIN</p>
              <PinField value={pin} onChange={setPin} label="New PIN" autoFocus />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Type it again</p>
              <PinField value={confirm} onChange={setConfirm} label="Confirm new PIN" />
            </div>
          </div>
        )}

        {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          {hasPin ? (
            <Button onClick={() => submit()} disabled={pending || pin.length !== 4}>
              {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
              {confirmLabel}
            </Button>
          ) : (
            <Button onClick={create} disabled={pending || pin.length !== 4 || confirm.length !== 4}>
              {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
              Create PIN
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
