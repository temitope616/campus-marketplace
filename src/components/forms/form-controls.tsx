"use client";

import { useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { CircleCheck, Eye, EyeOff, Loader2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { FormState } from "@/lib/form-state";

/** Label + control + hint + error, wired up for screen readers. */
export function Field({
  label,
  hint,
  error,
  optional,
  children,
  className,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string[] | string;
  optional?: boolean;
  children: (props: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => React.ReactNode;
  className?: string;
}) {
  const id = useId();
  const message = Array.isArray(error) ? error[0] : error;
  const describedBy = [hint ? `${id}-hint` : null, message ? `${id}-error` : null].filter(Boolean).join(" ");

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
        {optional && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
      </Label>
      {children({
        id,
        "aria-invalid": message ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })}
      {hint && !message && (
        <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">
          {hint}
        </p>
      )}
      {message && (
        <p id={`${id}-error`} className="text-xs font-medium text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}

type TextFieldProps = Omit<React.ComponentProps<typeof Input>, "id"> & {
  label: string;
  name: string;
  hint?: React.ReactNode;
  error?: string[] | string;
  optional?: boolean;
};

export function TextField({ label, hint, error, optional, className, ...inputProps }: TextFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} optional={optional} className={className}>
      {(a11y) => <Input className="h-11 bg-card" {...a11y} {...inputProps} />}
    </Field>
  );
}

export function PasswordField({ label, hint, error, className, ...inputProps }: Omit<TextFieldProps, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(a11y) => (
        <div className="relative">
          <Input type={visible ? "text" : "password"} className="h-11 bg-card pr-11" {...a11y} {...inputProps} />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30 outline-none"
            aria-label={visible ? "Hide password" : "Show password"}
          >
            {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      )}
    </Field>
  );
}

export function NativeSelect({
  label,
  hint,
  error,
  options,
  className,
  ...selectProps
}: Omit<React.ComponentProps<"select">, "id"> & {
  label: string;
  name: string;
  hint?: React.ReactNode;
  error?: string[] | string;
  options: { value: string; label: string }[];
}) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(a11y) => (
        <select
          {...a11y}
          {...selectProps}
          className="h-11 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none transition-[border-color,box-shadow] focus:border-ring focus:ring-3 focus:ring-ring/15 aria-invalid:border-destructive"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** Submit button that disables itself and shows a spinner while the action runs. */
export function SubmitButton({
  children,
  pendingLabel,
  className,
  ...props
}: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} className={className} {...props}>
      {pending && <Loader2 data-icon="inline-start" className="animate-spin" />}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

export function FormAlert({ state, className }: { state: Pick<FormState, "status" | "message">; className?: string }) {
  if (state.status === "idle" || !state.message) return null;
  const success = state.status === "success";
  return (
    <div
      role={success ? "status" : "alert"}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm leading-relaxed",
        success ? "border-primary/25 bg-brand-tint text-accent-foreground" : "border-destructive/25 bg-destructive/5 text-destructive",
        className
      )}
    >
      {success ? <CircleCheck className="mt-0.5 size-4 shrink-0" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" />}
      <p>{state.message}</p>
    </div>
  );
}
