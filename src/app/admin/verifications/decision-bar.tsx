"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { reviewVerificationAction } from "@/features/admin/actions";
import { cn } from "@/lib/utils";

const checks = ["Face on the ID card matches the live photo", "Live photo matches the face at sign-up", "Name and matric number match the ID card"];
const reasons = [
  "ID card photo is blurry or unreadable",
  "Live photo doesn't match the ID card",
  "Matric number doesn't match the ID card",
  "Not a valid LASU ID card",
  "Live photo is unclear (cap, sunglasses or poor light)",
];

/** Approve / reject, then jump straight to the next student in the queue. */
export function DecisionBar({ id, nextHref }: { id: string; nextHref: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [ticked, setTicked] = useState<boolean[]>(checks.map(() => false));
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");

  function decide(decision: "approve" | "reject") {
    start(async () => {
      const res = await reviewVerificationAction({ id, decision, note: decision === "reject" ? note : undefined });
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.push(nextHref, { scroll: false });
        router.refresh();
      } else toast.error(res.error);
    });
  }

  const allTicked = ticked.every(Boolean);
  return (
    <div className="border-t border-border bg-surface-sunken/40 p-4 sm:p-5">
      <fieldset>
        <legend className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Checklist</legend>
        <div className="mt-2 grid gap-1.5">
          {checks.map((c, i) => (
            <label key={c} className={cn("flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors", ticked[i] ? "border-primary/40 bg-brand-tint/50" : "border-border bg-card")}>
              <input
                type="checkbox"
                checked={ticked[i]}
                onChange={(e) => setTicked((t) => t.map((v, j) => (j === i ? e.target.checked : v)))}
                className="size-4 accent-[var(--primary)]"
              />
              {c}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="sticky bottom-0 mt-4 flex gap-2">
        <Button onClick={() => decide("approve")} disabled={pending} className="h-11 flex-1" variant={allTicked ? "default" : "outline"}>
          {pending ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Check data-icon="inline-start" />}
          Approve{allTicked ? "" : " anyway"}
        </Button>
        <Button variant="destructive" onClick={() => setOpen(true)} disabled={pending} className="h-11 flex-1">
          <X data-icon="inline-start" /> Reject
        </Button>
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">After you decide, the next student opens automatically.</p>

      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject verification</DialogTitle>
            <DialogDescription>The student sees this reason and can try again, so keep it clear and kind.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-1.5">
            {reasons.map((r) => (
              <button key={r} type="button" onClick={() => setNote(r)} className={cn("rounded-full px-2.5 py-1 text-xs font-medium", note === r ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-secondary")}>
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
