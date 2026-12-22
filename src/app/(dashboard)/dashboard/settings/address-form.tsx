"use client";

import { useActionState, useState } from "react";
import { updateAddressAction } from "@/features/profile/actions";
import { initialFormState } from "@/lib/form-state";
import { FormAlert, SubmitButton, TextField } from "@/components/forms/form-controls";
import { LocationButton, type Coords } from "@/components/checkout/delivery-picker";

/**
 * The user's delivery address, used for Chowdeck deliveries (as buyer) and pickups (as seller).
 * Street/area is what Chowdeck's map finds; the address line is the rider's directions.
 */
export function AddressForm({ address, area, coords: saved }: { address: string | null; area: string | null; coords: Coords }) {
  const [state, formAction] = useActionState(updateAddressAction, initialFormState);
  const [coords, setCoords] = useState<Coords>(saved);

  return (
    <form action={formAction} className="max-w-md space-y-5">
      <FormAlert state={state} />
      <TextField
        label="Street or area"
        name="area"
        maxLength={150}
        placeholder="e.g. Iba Road, Ojo"
        defaultValue={state.values?.area ?? area ?? ""}
        hint="What the Chowdeck rider's map looks for: a street, junction or area. Hostel names alone can't be found."
      />
      <LocationButton coords={coords} onCoords={setCoords} />
      <input type="hidden" name="lat" value={coords?.lat ?? ""} />
      <input type="hidden" name="lng" value={coords?.lng ?? ""} />
      <TextField
        label="Hostel, room and landmark"
        name="address"
        autoComplete="street-address"
        required
        minLength={10}
        maxLength={300}
        placeholder="e.g. Room 12, Unity Hostel, blue gate opposite the LASU main gate"
        defaultValue={state.values?.address ?? address ?? ""}
        hint="Directions the rider reads when they get close."
      />
      <SubmitButton pendingLabel="Saving…">Save address</SubmitButton>
    </form>
  );
}
