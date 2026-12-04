"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { reviewListingAction, reviewVerificationAction } from "@/features/admin/actions";

const quickReasons = {
  verification: ["Photo is blurry or unreadable", "Matric number doesn't match the document", "Not a valid LASU document"],
  listing: ["Photos are unclear or not of the actual item", "Prohibited item", "Description is misleading or too short"],
};

export function ReviewActions({ kind, id }: { kind: "verification" | "listing"; id: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");

  function decide(decision: "approve" | "reject") {
    startTransition(async () => {
      const action = kind === "verification" ? reviewVerificationAction : reviewListingAction;
      const res = await action({ id, decision, note: decision === "reject" ? note : undefined });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <div className="flex gap-2">
      <Button onClick={() => decide("approve")} disabled={pending} className="flex-1 sm:flex-none">
        {pending ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Check data-icon="inline-start" />}
        Approve
      </Button>
      <Button variant="destructive" onClick={() => setOpen(true)} disabled={pending} className="flex-1 sm:flex-none">
        <X data-icon="inline-start" /> Reject
      </Button>

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {kind === "verification" ? "verification" : "listing"}</DialogTitle>
            <DialogDescription>The student will see this reason, so keep it clear and kind.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            {quickReasons[kind].map((r) => (
              <button key={r} type="button" onClick={() => setNote(r)} className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium hover:bg-secondary">
                {r}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Reason"
            aria-label="Reason for rejection"
            className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => decide("reject")} disabled={pending || note.trim().length < 5}>
              {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
