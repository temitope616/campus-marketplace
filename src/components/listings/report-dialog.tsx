"use client";

import { useActionState, useState } from "react";
import { Flag } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormAlert, SubmitButton } from "@/components/forms/form-controls";
import { reportListingAction } from "@/features/listings/actions";
import { initialFormState } from "@/lib/form-state";
import { reportReasons } from "@/lib/listing-constants";

export function ReportDialog({ productId }: { productId: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(reportListingAction, initialFormState);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-destructive">
        <Flag className="size-4" /> Report this listing
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report this listing</DialogTitle>
          <DialogDescription>Reports are anonymous. The seller won&apos;t know who reported them.</DialogDescription>
        </DialogHeader>
        {state.status === "success" ? (
          <FormAlert state={state} />
        ) : (
          <form action={formAction} className="space-y-4">
            <FormAlert state={state} />
            <input type="hidden" name="productId" value={productId} />
            <fieldset className="space-y-1">
              <legend className="mb-1.5 text-sm font-medium">What&apos;s wrong?</legend>
              {reportReasons.map((r) => (
                <label key={r.value} className="flex h-10 cursor-pointer items-center gap-3 rounded-md px-2 text-sm hover:bg-muted">
                  <input type="radio" name="reason" value={r.value} required className="accent-[var(--primary)]" />
                  {r.label}
                </label>
              ))}
              {state.fieldErrors?.reason && <p className="text-xs font-medium text-destructive">{state.fieldErrors.reason[0]}</p>}
            </fieldset>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">
                Details <span className="font-normal text-muted-foreground">(optional)</span>
              </span>
              <textarea
                name="details"
                rows={3}
                maxLength={1000}
                className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
                placeholder="Anything that helps our team review it"
              />
            </label>
            <SubmitButton variant="destructive" className="w-full" pendingLabel="Sending…">
              Send report
            </SubmitButton>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
