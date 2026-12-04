"use client";

import { useActionState } from "react";
import { updateProfileAction } from "@/features/profile/actions";
import { initialFormState } from "@/lib/form-state";
import { FormAlert, NativeSelect, SubmitButton, TextField } from "@/components/forms/form-controls";

type Defaults = {
  name: string;
  email: string;
  phone: string;
  department: string;
  studentStatus: string;
  whatsappEnabled: boolean;
};

const statusOptions = [
  { value: "undergraduate", label: "Undergraduate student" },
  { value: "postgraduate", label: "Postgraduate student" },
  { value: "alumni", label: "Recent graduate (alumni)" },
];

/** Show numbers stored as +2348031234567 the way Nigerians type them: 08031234567. */
function localPhone(phone: string) {
  return phone.startsWith("+234") ? "0" + phone.slice(4) : phone;
}

export function ProfileForm({ defaults }: { defaults: Defaults }) {
  const [state, formAction] = useActionState(updateProfileAction, initialFormState);
  const v = state.values;
  const e = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <FormAlert state={state} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField label="Full name" name="name" autoComplete="name" required defaultValue={v?.name ?? defaults.name} error={e.name} />
        <TextField label="Email address" name="email_display" value={defaults.email} disabled readOnly hint="Your login email can't be changed here." />
        <TextField
          label="Phone number"
          name="phone"
          type="tel"
          inputMode="tel"
          optional
          placeholder="0803 123 4567"
          defaultValue={v?.phone ?? localPhone(defaults.phone)}
          error={e.phone}
        />
        <NativeSelect
          label="Student status"
          name="studentStatus"
          options={statusOptions}
          defaultValue={v?.studentStatus ?? defaults.studentStatus}
          error={e.studentStatus}
        />
        <TextField
          label="Department"
          name="department"
          optional
          placeholder="e.g. Computer Science"
          defaultValue={v?.department ?? defaults.department}
          error={e.department}
          className="sm:col-span-2"
        />
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-border p-4">
        <input
          type="checkbox"
          name="whatsappEnabled"
          defaultChecked={v ? v.whatsappEnabled === "on" : defaults.whatsappEnabled}
          className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
        />
        <span>
          <span className="block text-sm font-medium">Allow WhatsApp contact</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">
            Lets signed-in, verified students message you on WhatsApp from listings where you enable it. Your number is
            never shown publicly.
          </span>
        </span>
      </label>

      <div className="flex justify-end">
        <SubmitButton pendingLabel="Saving…">Save changes</SubmitButton>
      </div>
    </form>
  );
}
