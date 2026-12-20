"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deleteUserAction } from "@/features/admin/manage-actions";
import { cn } from "@/lib/utils";

const reasons = ["Fake or duplicate account", "Scam / fraud", "Not a LASU Ojo campus student", "User asked to be deleted"];

/** Permanently delete a user (with confirmation + reason). */
export function DeleteUserButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();

  function confirm() {
    start(async () => {
      const res = await deleteUserAction({ userId, reason });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <>
      <Button size="sm" variant="destructive" onClick={() => setOpen(true)}>
        <Trash2 data-icon="inline-start" /> Delete
      </Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {name}&apos;s account?</DialogTitle>
            <DialogDescription>
              This is permanent. Their profile, listings, messages and verification photos are removed. Accounts with money in their wallet or an open order can&apos;t be deleted.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            {reasons.map((r) => (
              <button key={r} type="button" onClick={() => setReason(r)} className={cn("rounded-full px-2.5 py-1 text-xs font-medium", reason === r ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-secondary")}>
                {r}
              </button>
            ))}
          </div>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            placeholder="Reason (kept in the audit log)"
            aria-label="Reason for deleting"
            className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirm} disabled={pending || reason.trim().length < 3}>
              {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
