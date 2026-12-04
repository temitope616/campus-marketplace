"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { cancelAccountDeletionAction, requestAccountDeletionAction } from "@/features/profile/actions";

const dateFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric" });

export function DeletionCard({ requestedAt }: { requestedAt: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  async function request() {
    const result = await requestAccountDeletionAction();
    if (!result.ok) {
      toast.error(result.error);
      throw new Error(result.error); // keeps the dialog open
    }
    toast.success(result.message);
    router.refresh();
  }

  function cancel() {
    startTransition(async () => {
      const result = await cancelAccountDeletionAction();
      if (result.ok) {
        toast.success(result.message);
        router.refresh();
      } else toast.error(result.error);
    });
  }

  if (requestedAt) {
    return (
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          You requested deletion on <span className="font-medium text-foreground">{dateFormat.format(new Date(requestedAt))}</span>.
          Our team will contact you by email.
        </p>
        <Button variant="outline" onClick={cancel} disabled={pending}>
          Cancel request
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="max-w-md text-sm text-muted-foreground">
        We&apos;ll review your request, remove your listings and personal data, and confirm by email.
      </p>
      <ConfirmDialog
        trigger={<Button variant="destructive">Request deletion</Button>}
        title="Delete your CampusCycle account?"
        description="Your listings, messages and profile will be permanently removed once our team processes the request. You can cancel before then."
        confirmLabel="Request deletion"
        destructive
        onConfirm={request}
      />
    </div>
  );
}
