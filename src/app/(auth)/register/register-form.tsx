"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registerAction } from "@/features/auth/actions";
import { initialFormState } from "@/lib/form-state";
import {
  FormAlert,
  NativeSelect,
  PasswordField,
  SubmitButton,
  TextField,
} from "@/components/forms/form-controls";

const statusOptions = [
  { value: "undergraduate", label: "Undergraduate student" },
  { value: "postgraduate", label: "Postgraduate student" },
  { value: "alumni", label: "Recent graduate (alumni)" },
];

export function RegisterForm() {
  const [state, formAction] = useActionState(registerAction, initialFormState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="mt-8 space-y-5" noValidate>
      <FormAlert state={state} />

      <TextField label="Full name" name="name" autoComplete="name" required defaultValue={v.name} error={e.name} />
      <TextField
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={v.email}
        error={e.email}
        hint="Any email you check regularly. We'll send a confirmation link."
      />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="new-password"
        required
        minLength={8}
        error={e.password}
        hint="At least 8 characters, with a letter and a number."
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <NativeSelect
          label="Student status"
          name="studentStatus"
          options={statusOptions}
          defaultValue={v.studentStatus ?? "undergraduate"}
          error={e.studentStatus}
        />
        <TextField
          label="Phone number"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          optional
          placeholder="0803 123 4567"
          defaultValue={v.phone}
          error={e.phone}
        />
      </div>

      <TextField
        label="Department"
        name="department"
        optional
        placeholder="e.g. Computer Science"
        defaultValue={v.department}
        error={e.department}
      />

      <div className="rounded-lg bg-muted/70 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground">
        University: <span className="font-medium text-foreground">Lagos State University (LASU)</span>. You&apos;ll
        confirm you&apos;re a student with your matric number before you can sell.
      </div>

      <div className="space-y-1.5">
        <label className="flex items-start gap-2.5 text-sm leading-relaxed">
          <input
            type="checkbox"
            name="acceptTerms"
            required
            defaultChecked={v.acceptTerms === "on"}
            className="mt-1 size-4 shrink-0 accent-[var(--primary)]"
          />
          <span>
            I agree to the{" "}
            <Link href="/terms" target="_blank" className="font-medium text-primary hover:underline">
              Terms of use
            </Link>{" "}
            and{" "}
            <Link href="/privacy" target="_blank" className="font-medium text-primary hover:underline">
              Privacy policy
            </Link>
            .
          </span>
        </label>
        {e.acceptTerms && <p className="text-xs font-medium text-destructive">{e.acceptTerms[0]}</p>}
      </div>

      <SubmitButton className="h-11 w-full" pendingLabel="Creating account…">
        Create account
      </SubmitButton>
    </form>
  );
}
