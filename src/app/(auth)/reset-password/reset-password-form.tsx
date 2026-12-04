"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { resetPasswordAction } from "@/features/auth/actions";
import { initialFormState } from "@/lib/form-state";
import { FormAlert, PasswordField, SubmitButton } from "@/components/forms/form-controls";

export function ResetPasswordForm() {
  const params = useSearchParams();
  const token = params.get("token");
  const [state, formAction] = useActionState(resetPasswordAction, initialFormState);

  if (!token || params.get("error")) {
    return (
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">This reset link has expired</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Reset links work once and expire after 1 hour. Request a new one and use it straight away.
        </p>
        <Button asChild className="mt-8 h-11 w-full">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold sm:text-3xl">Choose a new password</h1>
      <p className="mt-2 text-sm text-muted-foreground">You&apos;ll be signed out on all other devices.</p>

      <form action={formAction} className="mt-8 space-y-5" noValidate>
        <FormAlert state={state} />
        <input type="hidden" name="token" value={token} />
        <PasswordField
          label="New password"
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
          error={state.fieldErrors?.password}
          hint="At least 8 characters, with a letter and a number."
        />
        <PasswordField
          label="Confirm new password"
          name="confirmPassword"
          autoComplete="new-password"
          required
          error={state.fieldErrors?.confirmPassword}
        />
        <SubmitButton className="h-11 w-full" pendingLabel="Saving…">
          Save new password
        </SubmitButton>
      </form>
    </>
  );
}
