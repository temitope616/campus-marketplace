"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { moderateUserAction, resolveReportAction } from "@/features/admin/manage-actions";
import { resolveDisputeAction } from "@/features/orders/actions";
import { adminCancelRiderAction, adminRefreshDeliveryAction, adminSetFaultAction, adminTopUpNowAction } from "@/features/delivery/actions";
import { reviewWithdrawalAction } from "@/features/wallet/actions";

type R = { ok: boolean; message?: string; error?: string };

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<R>, onDone?: () => void) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "Done");
        onDone?.();
        router.refresh();
      } else toast.error(res.error ?? "Failed");
    });
  return { pending, run };
}

/** A button that asks for a note before running an admin action. */
function NoteDialog({
  trigger,
  title,
  description,
  confirm,
  destructive,
  minLength = 5,
  extra,
  onSubmit,
}: {
  trigger: (open: () => void) => React.ReactNode;
  title: string;
  description: string;
  confirm: string;
  destructive?: boolean;
  minLength?: number;
  extra?: React.ReactNode;
  onSubmit: (note: string) => Promise<R>;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const { pending, run } = useRun();
  return (
    <>
      {trigger(() => setOpen(true))}
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {extra}
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Note / reason (recorded in the audit log)"
            aria-label="Note"
            className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button variant={destructive ? "destructive" : "default"} disabled={pending || note.trim().length < minLength} onClick={() => run(() => onSubmit(note), () => setOpen(false))}>
              {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
              {confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DisputeControls({ orderId, hasDeliveryFee = false }: { orderId: string; hasDeliveryFee?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <NoteDialog
        trigger={(o) => <Button size="sm" onClick={o}>Release to seller</Button>}
        title="Release payment to the seller?"
        description="Use when the item was delivered as described."
        confirm="Release"
        onSubmit={(note) => resolveDisputeAction(orderId, "release", note)}
      />
      <NoteDialog
        trigger={(o) => <Button size="sm" variant="destructive" onClick={o}>Refund buyer</Button>}
        title="Refund the buyer?"
        description="The full amount returns to the buyer's wallet and the listing goes back on sale."
        confirm="Refund"
        destructive
        onSubmit={(note) => resolveDisputeAction(orderId, "refund", note)}
      />
      {hasDeliveryFee && (
        <NoteDialog
          trigger={(o) => <Button size="sm" variant="outline" className="border-destructive/50 text-destructive hover:bg-destructive/8" onClick={o}>Refund item only</Button>}
          title="Refund the item but keep the delivery fee?"
          description="For a failed delivery that was the buyer's fault (couldn't be reached, wrong address). The item price returns to the buyer; the rider fee they paid is kept because Chowdeck was already paid."
          confirm="Refund item only"
          destructive
          onSubmit={(note) => resolveDisputeAction(orderId, "refund_item", note)}
        />
      )}
    </div>
  );
}

/** Admin tools for one Chowdeck delivery. */
export function DeliveryControls({ deliveryId, canRefresh, canCancel, fault }: { deliveryId: string; canRefresh: boolean; canCancel: boolean; fault: "seller" | "buyer" | "rider" | null }) {
  const { pending, run } = useRun();
  const [choice, setChoice] = useState<"seller" | "buyer" | "rider" | "none">(fault ?? "none");
  return (
    <div className="flex flex-wrap gap-2">
      {canRefresh && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => adminRefreshDeliveryAction(deliveryId))}>
          {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
          Refresh from Chowdeck
        </Button>
      )}
      {canCancel && (
        <NoteDialog
          trigger={(o) => <Button size="sm" variant="outline" className="border-destructive/50 text-destructive hover:bg-destructive/8" onClick={o}>Cancel rider</Button>}
          title="Cancel the booked rider?"
          description="Only possible before pickup; Chowdeck refunds the wallet. The orders stay held: then refund or release them on Orders & disputes."
          confirm="Cancel rider"
          destructive
          onSubmit={(note) => adminCancelRiderAction(deliveryId, note)}
        />
      )}
      <NoteDialog
        trigger={(o) => <Button size="sm" variant="outline" onClick={o}>{fault ? `Fault: ${fault}` : "Set fault"}</Button>}
        title="Who was at fault?"
        description="Each fault is a delivery strike. Clearing a seller's fault gives their re-booking penalty back."
        confirm="Save"
        extra={
          <select value={choice} onChange={(e) => setChoice(e.target.value as typeof choice)} aria-label="Fault" className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm">
            <option value="none">Nobody (no strike)</option>
            <option value="seller">Seller (wasn&apos;t ready / cancelled)</option>
            <option value="buyer">Buyer (couldn&apos;t be reached / wrong address)</option>
            <option value="rider">Rider / Chowdeck</option>
          </select>
        }
        onSubmit={(note) => adminSetFaultAction(deliveryId, choice, note)}
      />
    </div>
  );
}

export function TopUpNowButton() {
  const { pending, run } = useRun();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => adminTopUpNowAction())}>
      {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
      Top up now
    </Button>
  );
}

export function WithdrawalControls({ id }: { id: string }) {
  const { pending, run } = useRun();
  return (
    <div className="flex gap-2">
      <Button size="sm" disabled={pending} onClick={() => run(() => reviewWithdrawalAction(id, "approve"))}>
        {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
        Approve &amp; send
      </Button>
      <NoteDialog
        trigger={(o) => <Button size="sm" variant="outline" onClick={o} disabled={pending}>Reject</Button>}
        title="Reject withdrawal?"
        description="The money goes back to the user's wallet."
        confirm="Reject"
        destructive
        onSubmit={(note) => reviewWithdrawalAction(id, "reject", note)}
      />
    </div>
  );
}

export function UserControls({ userId, banned }: { userId: string; banned: boolean }) {
  const [days, setDays] = useState("7");
  const { pending, run } = useRun();
  if (banned) {
    return (
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => moderateUserAction({ userId, action: "reactivate" }))}>
        Reactivate
      </Button>
    );
  }
  return (
    <div className="flex gap-2">
      <NoteDialog
        trigger={(o) => <Button size="sm" variant="outline" onClick={o}>Suspend</Button>}
        title="Suspend this user?"
        description="They're signed out and can't log in until the suspension ends. Their listings are hidden."
        confirm="Suspend"
        destructive
        extra={
          <label className="text-sm">
            Days{" "}
            <input value={days} onChange={(e) => setDays(e.target.value)} inputMode="numeric" className="ml-2 h-9 w-20 rounded-md border border-input bg-card px-2" />
          </label>
        }
        onSubmit={(reason) => moderateUserAction({ userId, action: "suspend", days: Number(days) || 7, reason })}
      />
      <NoteDialog
        trigger={(o) => <Button size="sm" variant="destructive" onClick={o}>Ban</Button>}
        title="Ban this user permanently?"
        description="They're signed out and can't log in again unless reactivated."
        confirm="Ban"
        destructive
        onSubmit={(reason) => moderateUserAction({ userId, action: "ban", reason })}
      />
    </div>
  );
}

export function ReportControls({ id, hasListing }: { id: string; hasListing: boolean }) {
  const [remove, setRemove] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <NoteDialog
        trigger={(o) => <Button size="sm" onClick={o}>Resolve</Button>}
        title="Resolve report"
        description="Record what you did about this report."
        confirm="Resolve"
        minLength={3}
        extra={
          hasListing ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} className="size-4 accent-[var(--primary)]" />
              Remove the listing (seller is notified with your note)
            </label>
          ) : null
        }
        onSubmit={(note) => resolveReportAction({ id, outcome: "resolved", note, removeListing: remove })}
      />
      <NoteDialog
        trigger={(o) => <Button size="sm" variant="outline" onClick={o}>Dismiss</Button>}
        title="Dismiss report"
        description="Use when nothing breaks the rules."
        confirm="Dismiss"
        minLength={3}
        onSubmit={(note) => resolveReportAction({ id, outcome: "dismissed", note })}
      />
    </div>
  );
}
