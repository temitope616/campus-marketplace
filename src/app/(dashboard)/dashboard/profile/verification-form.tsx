"use client";

import { useActionState, useState } from "react";
import { FileImage, Loader2, Upload, X } from "lucide-react";
import { submitVerificationAction } from "@/features/profile/actions";
import { documentTypeLabels, documentTypes } from "@/features/profile/schemas";
import { initialFormState } from "@/lib/form-state";
import { uploadImage } from "@/lib/client-upload";
import { FormAlert, NativeSelect, SubmitButton, TextField } from "@/components/forms/form-controls";

type Upload =
  | { state: "empty" }
  | { state: "uploading"; name: string; progress: number }
  | { state: "done"; name: string; publicId: string; previewUrl: string }
  | { state: "error"; message: string };

export function VerificationForm() {
  const [state, formAction] = useActionState(submitVerificationAction, initialFormState);
  const [upload, setUpload] = useState<Upload>({ state: "empty" });
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};

  async function handleFile(file: File) {
    setUpload({ state: "uploading", name: file.name, progress: 0 });
    const result = await uploadImage("verification", file, {
      maxSize: 2000, // keep text on documents readable
      onProgress: (progress) => setUpload({ state: "uploading", name: file.name, progress }),
    });
    if (result.ok) {
      setUpload({ state: "done", name: file.name, publicId: result.publicId, previewUrl: URL.createObjectURL(file) });
    } else {
      setUpload({ state: "error", message: result.error });
    }
  }

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <FormAlert state={state} />

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Matric number"
          name="matricNumber"
          required
          autoCapitalize="characters"
          placeholder="As printed on your ID card"
          defaultValue={v.matricNumber}
          error={e.matricNumber}
        />
        <NativeSelect
          label="Document"
          name="documentType"
          defaultValue={v.documentType ?? "id_card"}
          options={documentTypes.map((t) => ({ value: t, label: documentTypeLabels[t] }))}
          error={e.documentType}
        />
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium">Photo of the document</p>
        <input type="hidden" name="documentPublicId" value={upload.state === "done" ? upload.publicId : ""} />

        {upload.state === "done" ? (
          <div className="flex items-center gap-3 rounded-lg border border-border p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the user's own file */}
            <img src={upload.previewUrl} alt="Your uploaded document" className="size-16 rounded-md object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{upload.name}</p>
              <p className="text-xs text-primary">Uploaded privately</p>
            </div>
            <button
              type="button"
              onClick={() => setUpload({ state: "empty" })}
              className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label="Choose a different photo"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-input bg-surface-sunken/50 px-4 py-8 text-center transition-colors hover:border-primary/50 hover:bg-brand-tint/40 focus-within:ring-3 focus-within:ring-ring/20">
            {upload.state === "uploading" ? (
              <>
                <Loader2 className="size-6 animate-spin text-primary" />
                <span className="text-sm font-medium">Uploading… {upload.progress}%</span>
              </>
            ) : (
              <>
                <span className="flex size-10 items-center justify-center rounded-full bg-brand-tint text-primary">
                  {upload.state === "error" ? <FileImage className="size-5" /> : <Upload className="size-5" />}
                </span>
                <span className="text-sm font-medium">Tap to take or choose a photo</span>
                <span className="text-xs text-muted-foreground">Make sure your name and matric number are readable</span>
              </>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={upload.state === "uploading"}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void handleFile(file);
              }}
            />
          </label>
        )}
        {upload.state === "error" && <p className="text-xs font-medium text-destructive">{upload.message}</p>}
        {e.documentPublicId && upload.state !== "done" && (
          <p className="text-xs font-medium text-destructive">{e.documentPublicId[0]}</p>
        )}
      </div>

      <div className="flex justify-end">
        <SubmitButton disabled={upload.state !== "done"} pendingLabel="Submitting…">
          Submit for review
        </SubmitButton>
      </div>
    </form>
  );
}
