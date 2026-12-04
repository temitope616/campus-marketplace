"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import { resendVerificationAction } from "@/features/auth/actions";
import { initialFormState } from "@/lib/form-state";
import { FormAlert, SubmitButton, TextField } from "@/components/forms/form-controls";

export function VerifyEmailPanel() {
  const params = useSearchParams();
  const email = params.get("email") ?? "";
  const linkError = params.get("error"); // set by Better Auth when a link is invalid/expired
  const [state, formAction] = useActionState(resendVerificationAction, initialFormState);

  return (
    <div>
      <div className="flex size-12 items-center justify-center rounded-full bg-brand-tint text-primary">
        <MailCheck className="size-6" aria-hidden="true" />
      </div>
      <h1 className="mt-5 text-2xl font-semibold sm:text-3xl">
        {linkError ? "That link didn't work" : "Check your email"}
      </h1>
      <p className="mt-3 leading-relaxed text-muted-foreground">
        {linkError ? (
          "Confirmation links expire after 24 hours and can only be used once. Request a new one below."
        ) : (
          <>
            We sent a confirmation link to{" "}
            {email ? <span className="font-medium text-foreground">{email}</span> : "your email address"}. Click it
            to activate your account{params.get("resent") ? " (we've just sent a fresh one)" : ""}.
          </>
        )}
      </p>

      <ul className="mt-6 space-y-2 rounded-lg bg-muted/70 p-4 text-sm leading-relaxed text-muted-foreground">
        <li>• Can&apos;t find it? Check your Spam or Promotions folder.</li>
        <li>• The link expires in 24 hours.</li>
      </ul>

      <form action={formAction} className="mt-8 space-y-4">
        <FormAlert state={state} />
        <TextField
          label="Didn't get it? Resend to"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={email}
          error={state.fieldErrors?.email}
        />
        <SubmitButton variant="outline" className="h-11 w-full" pendingLabel="Sending…">
          Resend confirmation email
        </SubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already confirmed?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
