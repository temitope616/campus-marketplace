"use client";

import { useActionState } from "react";
import { updateAddressAction } from "@/features/profile/actions";
import { initialFormState } from "@/lib/form-state";
import { FormAlert, SubmitButton, TextField } from "@/components/forms/form-controls";

/** The user's delivery address. Chowdeck deliveries go here automatically. */
export function AddressForm({ address }: { address: string | null }) {
  const [state, formAction] = useActionState(updateAddressAction, initialFormState);

  return (
    <form action={formAction} className="max-w-md space-y-5">
      <FormAlert state={state} />
      <TextField
        label="Address"
        name="address"
        autoComplete="street-address"
        required
        minLength={10}
        maxLength={300}
        placeholder="e.g. Room 12, Unity Hostel, Iba Road, opposite LASU gate"
        defaultValue={state.values?.address ?? address ?? ""}
        hint="Hostel or home address around Ojo campus, with a landmark the rider can find."
      />
      <SubmitButton pendingLabel="Saving…">Save address</SubmitButton>
    </form>
  );
}
