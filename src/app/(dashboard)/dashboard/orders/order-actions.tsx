"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ditherBurst } from "@/components/fx/dither-burst";
import { confirmReceivedAction, markDeliveredAction, openDisputeAction, sellerCancelOrderAction } from "@/features/orders/actions";

type Kind = "confirm" | "dispute" | "cancel" | null;

export function OrderActions({ orderId, role, delivered }: { orderId: string; role: "buyer" | "seller"; delivered: boolean }) {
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
          <Button size="sm" onClick={() => setDialog("confirm")} disabled={pending}>
            I received it
          </Button>
          <Button size="sm" variant="outline" onClick={() => setDialog("dispute")} disabled={pending}>
            Report a problem
          </Button>
        </>
      ) : (
        <>
          {!delivered && (
            <Button size="sm" onClick={() => run(() => markDeliveredAction(orderId))} disabled={pending}>
              {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
              Mark as delivered
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setDialog("cancel")} disabled={pending}>
            Cancel &amp; refund
          </Button>
        </>
      )}

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && !pending && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialog === "confirm" ? "Confirm you received the item?" : dialog === "dispute" ? "Report a problem" : "Cancel this order?"}
            </DialogTitle>
            <DialogDescription>
              {dialog === "confirm"
                ? "Only confirm if you have the item and it's as described. The payment will be released to the seller and can't be reversed."
                : dialog === "dispute"
                  ? "The money stays on hold while our team looks into it. Tell us what went wrong."
                  : "The buyer will get a full refund and your listing goes back on sale."}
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
              variant={dialog === "confirm" ? "default" : "destructive"}
              disabled={pending || (dialog === "dispute" && reason.trim().length < 10)}
              onClick={() =>
                run(
                  () =>
                    dialog === "confirm" ? confirmReceivedAction(orderId) : dialog === "dispute" ? openDisputeAction(orderId, reason) : sellerCancelOrderAction(orderId),
                  dialog === "confirm"
                )
              }
            >
              {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
              {dialog === "confirm" ? "Yes, release payment" : dialog === "dispute" ? "Report problem" : "Cancel & refund"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
