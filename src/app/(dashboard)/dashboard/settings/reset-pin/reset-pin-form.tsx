"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PinField } from "@/components/shared/pin-dialog";
import { resetPinWithLinkAction } from "@/features/wallet/pin-actions";

export function ResetPinForm({ token }: { token: string }) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await resetPinWithLinkAction(token, pin, confirm);
          if (res.ok) {
            toast.success(res.message);
            router.replace("/dashboard/settings#pin");
          } else toast.error(res.error);
        });
      }}
    >
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">New PIN</p>
        <PinField value={pin} onChange={setPin} label="New PIN" autoFocus />
      </div>
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">Type it again</p>
        <PinField value={confirm} onChange={setConfirm} label="Confirm new PIN" />
      </div>
      <p className="text-xs text-muted-foreground">Don&apos;t use 1234, 0000 or your bank PIN.</p>
      <Button type="submit" className="w-full" disabled={pending || pin.length !== 4 || confirm.length !== 4}>
        {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
        Save new PIN
      </Button>
    </form>
  );
}
