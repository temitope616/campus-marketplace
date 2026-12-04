"use client";

import { useActionState } from "react";
import { updateNotificationPrefsAction } from "@/features/profile/actions";
import { initialFormState } from "@/lib/form-state";
import { FormAlert, SubmitButton } from "@/components/forms/form-controls";

export function NotificationPrefsForm({ emailNotifications }: { emailNotifications: boolean }) {
  const [state, formAction] = useActionState(updateNotificationPrefsAction, initialFormState);

  return (
    <form action={formAction} className="space-y-4">
      <FormAlert state={state} />
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="emailNotifications"
          defaultChecked={emailNotifications}
          className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
        />
        <span>
          <span className="block text-sm font-medium">Email me about important activity</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            Listing approvals, verification results and payment receipts. Account security emails are always sent.
          </span>
        </span>
      </label>
      <SubmitButton variant="outline" pendingLabel="Saving…">
        Save preferences
      </SubmitButton>
    </form>
  );
}
