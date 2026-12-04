import { z } from "zod";

/**
 * Standard result returned by every form server action.
 * `values` echoes back what the user typed (never passwords) so forms keep their input after an error.
 */
export type FormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
};

export const initialFormState: FormState = { status: "idle" };

export function fromZodError(error: z.ZodError, values?: Record<string, string>): FormState {
  return {
    status: "error",
    message: "Please fix the highlighted fields.",
    fieldErrors: z.flattenError(error).fieldErrors as Record<string, string[] | undefined>,
    values,
  };
}

export function formError(message: string, values?: Record<string, string>): FormState {
  return { status: "error", message, values };
}

export function formSuccess(message: string): FormState {
  return { status: "success", message };
}

/** FormData → plain object of strings, skipping files and any field named like a password. */
export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !/password/i.test(key)) values[key] = value;
  }
  return values;
}
