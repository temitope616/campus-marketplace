"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, KeyRound, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PinField } from "@/components/shared/pin-dialog";
import { changePinAction, createPinAction, requestPinResetAction } from "@/features/wallet/pin-actions";

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

/** Create a PIN, change it (needs the current PIN), or reset a forgotten one by email link. */
export function PinSettings({ hasPin }: { hasPin: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "change">("idle");
  const [current, setCurrent] = useState("");
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reset = () => {
    setCurrent("");
    setPin("");
    setConfirm("");
  };

  function create() {
    start(async () => {
      const res = await createPinAction(pin, confirm);
      if (res.ok) {
        toast.success(res.message);
        reset();
        router.refresh();
      } else toast.error(res.error);
    });
  }

  function change() {
    start(async () => {
      const res = await changePinAction(current, pin, confirm);
      if (res.ok) {
        toast.success(res.message);
        reset();
        setMode("idle");
      } else toast.error(res.error);
    });
  }

  function emailReset() {
    start(async () => {
      const res = await requestPinResetAction();
      if (res.ok) setSent(res.message);
      else toast.error(res.error);
    });
  }

  if (!hasPin) {
    return (
      <div className="max-w-sm space-y-3">
        <p className="text-sm text-muted-foreground">You&apos;ll need this 4-digit PIN every time you pay from your wallet or withdraw. Don&apos;t use 1234, 0000 or your bank PIN.</p>
        <Labeled label="New PIN">
          <PinField value={pin} onChange={setPin} label="New PIN" />
        </Labeled>
        <Labeled label="Type it again">
          <PinField value={confirm} onChange={setConfirm} label="Confirm new PIN" />
        </Labeled>
        <Button onClick={create} disabled={pending || pin.length !== 4 || confirm.length !== 4}>
          {pending ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <KeyRound data-icon="inline-start" />}
          Create PIN
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 text-sm font-medium text-primary">
        <CircleCheck className="size-4" /> Your transaction PIN is set. It&apos;s stored encrypted (hashed): nobody, not even CampusCycle, can see it.
      </p>

      {mode === "change" ? (
        <div className="max-w-sm space-y-3">
          <Labeled label="Current PIN">
            <PinField value={current} onChange={setCurrent} label="Current PIN" autoFocus />
          </Labeled>
          <Labeled label="New PIN">
            <PinField value={pin} onChange={setPin} label="New PIN" />
          </Labeled>
          <Labeled label="Type the new PIN again">
            <PinField value={confirm} onChange={setConfirm} label="Confirm new PIN" />
          </Labeled>
          <div className="flex gap-2">
            <Button onClick={change} disabled={pending || current.length !== 4 || pin.length !== 4 || confirm.length !== 4}>
              {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
              Save new PIN
            </Button>
            <Button variant="ghost" onClick={() => { setMode("idle"); reset(); }} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setMode("change")}>
            <KeyRound data-icon="inline-start" /> Change PIN
          </Button>
          <Button variant="outline" onClick={emailReset} disabled={pending}>
            {pending ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Mail data-icon="inline-start" />}
            Forgot PIN? Reset by email
          </Button>
        </div>
      )}

      {sent && (
        <p role="status" className="rounded-lg bg-brand-tint px-3.5 py-3 text-sm text-accent-foreground">
          {sent} The PIN can only be reset from the link in that email.
        </p>
      )}
    </div>
  );
}
