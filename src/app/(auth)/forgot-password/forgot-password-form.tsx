"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { forgotPasswordAction } from "@/features/auth/actions";
import { initialFormState } from "@/lib/form-state";
import { FormAlert, SubmitButton, TextField } from "@/components/forms/form-controls";

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(forgotPasswordAction, initialFormState);

  return (
    <>
      <Link href="/login" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Back to log in
      </Link>
      <h1 className="mt-6 text-2xl font-semibold sm:text-3xl">Forgot your password?</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Enter the email you registered with and we&apos;ll send you a link to choose a new password.
      </p>

      <form action={formAction} className="mt-8 space-y-5" noValidate>
        <FormAlert state={state} />
        <TextField
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.values?.email}
          error={state.fieldErrors?.email}
        />
        <SubmitButton className="h-11 w-full" pendingLabel="Sending…">
          Send reset link
        </SubmitButton>
      </form>
    </>
  );
}
