"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PackageCheck, Truck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ditherBurst } from "@/components/fx/dither-burst";
import { confirmReceivedAction, markDeliveredAction, openDisputeAction, sellerCancelOrderAction } from "@/features/orders/actions";

type Kind = "confirm" | "dispute" | "cancel" | "sent" | null;

/**
 * @param delivered the buyer may confirm receipt (seller marked it sent, or the rider delivered it)
 * @param manualSend the seller marks "sent" themselves (meetups); Chowdeck orders update on pickup
 * @param canCancel the seller may still cancel (for Chowdeck: until the rider picks it up)
 */
export function OrderActions({
  orderId,
  role,
  delivered,
  manualSend = true,
  canCancel = true,
  cancelNote,
}: {
  orderId: string;
  role: "buyer" | "seller";
  delivered: boolean;
  manualSend?: boolean;
  canCancel?: boolean;
  cancelNote?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dialog, setDialog] = useState<Kind>(null);
  const [reason, setReason] = useState("");

  function run(fn: () => Promise<{ ok: boolean; message?: string; error?: string }>, celebrate = false) {
    start(async () => {
      const res = await fn();
      if (res.ok) {
        if (celebrate) ditherBurst();
        toast.success(res.message ?? "Done");
        setDialog(null);
        router.refresh();
      } else toast.error(res.error ?? "Something went wrong");
    });
  }

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {role === "buyer" ? (
        <>
          {/* The buyer can only confirm after the seller has said the package was sent out. */}
          {delivered && (
            <Button size="sm" onClick={() => setDialog("confirm")} disabled={pending}>
              <PackageCheck data-icon="inline-start" /> I&apos;ve received it
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setDialog("dispute")} disabled={pending}>
            Report a problem
          </Button>
        </>
      ) : (
        <>
          {manualSend && !delivered && (
            <Button size="sm" onClick={() => setDialog("sent")} disabled={pending}>
              <Truck data-icon="inline-start" /> I&apos;ve sent the package out
            </Button>
          )}
          {canCancel && (
            <Button size="sm" variant="outline" className="border-destructive/50 text-destructive hover:bg-destructive/8" onClick={() => setDialog("cancel")} disabled={pending}>
              Cancel &amp; refund
            </Button>
          )}
        </>
      )}

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && !pending && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === "confirm" ? "Confirm you received the item?" : dialog === "dispute" ? "Report a problem" : dialog === "sent" ? "Have you sent the package out?" : "Cancel this order?"}
            </DialogTitle>
            <DialogDescription>
              {dialog === "confirm"
                ? "Only confirm if you have the item and it's as described. The payment will be released to the seller and can't be reversed."
                : dialog === "dispute"
                  ? "The money stays on hold while our team looks into it. Tell us what went wrong."
                  : dialog === "sent"
                    ? "Only tap this once the item has left your hands (given to the Chowdeck rider, or handed to the buyer at the meetup). The buyer will then be asked to confirm they received it, and you get paid when they do."
                    : (cancelNote ?? "The buyer will get a full refund and the pieces go back on sale.")}
            </DialogDescription>
          </DialogHeader>
          {dialog === "dispute" && (
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              maxLength={1000}
              placeholder="e.g. Item never arrived / screen is cracked / not what was described"
              aria-label="What went wrong"
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
            />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)} disabled={pending}>
              Back
            </Button>
            <Button
              variant={dialog === "confirm" || dialog === "sent" ? "default" : "destructive"}
              disabled={pending || (dialog === "dispute" && reason.trim().length < 10)}
              onClick={() =>
                run(
                  () =>
                    dialog === "confirm"
                      ? confirmReceivedAction(orderId)
                      : dialog === "dispute"
                        ? openDisputeAction(orderId, reason)
                        : dialog === "sent"
                          ? markDeliveredAction(orderId)
                          : sellerCancelOrderAction(orderId),
                  dialog === "confirm"
                )
              }
            >
              {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
              {dialog === "confirm" ? "Yes, release payment" : dialog === "dispute" ? "Report problem" : dialog === "sent" ? "Yes, it's on its way" : "Cancel & refund"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
