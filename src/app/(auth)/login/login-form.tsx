"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { loginAction } from "@/features/auth/actions";
import { initialFormState } from "@/lib/form-state";
import { FormAlert, PasswordField, SubmitButton, TextField } from "@/components/forms/form-controls";

export function LoginForm() {
  const params = useSearchParams();
  const [state, formAction] = useActionState(loginAction, initialFormState);

  const notice = params.get("reset")
    ? "Password updated. Log in with your new password."
    : params.get("next")
      ? "Please log in to continue."
      : null;

  return (
    <form action={formAction} className="mt-8 space-y-5" noValidate>
      {notice && state.status === "idle" && <FormAlert state={{ status: "success", message: notice }} />}
      <FormAlert state={state} />

      <input type="hidden" name="next" value={params.get("next") ?? ""} />

      <TextField
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <div className="space-y-1.5">
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          required
          error={state.fieldErrors?.password}
        />
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-sm font-medium text-primary hover:underline">
            Forgot password?
          </Link>
        </div>
      </div>

      <SubmitButton className="h-11 w-full" pendingLabel="Logging in…">
        Log in
      </SubmitButton>
    </form>
  );
}
