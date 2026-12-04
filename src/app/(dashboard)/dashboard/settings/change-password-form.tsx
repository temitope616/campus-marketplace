"use client";

import { useActionState } from "react";
import { changePasswordAction } from "@/features/auth/actions";
import { initialFormState } from "@/lib/form-state";
import { FormAlert, PasswordField, SubmitButton } from "@/components/forms/form-controls";

export function ChangePasswordForm() {
  const [state, formAction] = useActionState(changePasswordAction, initialFormState);
  const e = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="max-w-md space-y-5" noValidate>
      <FormAlert state={state} />
      <PasswordField
        label="Current password"
        name="currentPassword"
        autoComplete="current-password"
        required
        error={e.currentPassword}
      />
      <PasswordField
        label="New password"
        name="newPassword"
        autoComplete="new-password"
        required
        minLength={8}
        error={e.newPassword}
        hint="At least 8 characters, with a letter and a number."
      />
      <PasswordField
        label="Confirm new password"
        name="confirmPassword"
        autoComplete="new-password"
        required
        error={e.confirmPassword}
      />
      <SubmitButton pendingLabel="Updating…">Update password</SubmitButton>
    </form>
  );
}
