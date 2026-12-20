"use client";

import { useActionState, useState } from "react";
import { Camera, FileImage, Hash, IdCard, Loader2, Upload, X } from "lucide-react";
import { submitVerificationAction } from "@/features/profile/actions";
import { initialFormState } from "@/lib/form-state";
import { uploadImage } from "@/lib/client-upload";
import { FaceCapture, type CapturedPhoto } from "@/components/forms/face-capture";
import { FormAlert, SubmitButton, TextField } from "@/components/forms/form-controls";

type UploadState =
  | { state: "empty" }
  | { state: "uploading"; name: string; progress: number }
  | { state: "done"; name: string; publicId: string; previewUrl: string }
  | { state: "error"; message: string };

/** Upload a private photo to Cloudinary (only admins can view it, via expiring links). */
function usePrivateUpload() {
  const [upload, setUpload] = useState<UploadState>({ state: "empty" });
  async function send(file: File | Blob, name: string, maxSize = 2000) {
    setUpload({ state: "uploading", name, progress: 0 });
    const asFile = file instanceof File ? file : new File([file], name, { type: "image/jpeg" });
    const result = await uploadImage("verification", asFile, {
      maxSize, // keep text on documents readable
      onProgress: (progress) => setUpload({ state: "uploading", name, progress }),
    });
    if (result.ok) {
      setUpload({ state: "done", name, publicId: result.publicId, previewUrl: URL.createObjectURL(asFile) });
    } else {
      setUpload({ state: "error", message: result.error });
    }
  }
  return { upload, send, reset: () => setUpload({ state: "empty" }) };
}

export function VerificationForm() {
  const [state, formAction] = useActionState(submitVerificationAction, initialFormState);
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const doc = usePrivateUpload();
  const selfieUpload = usePrivateUpload();
  const [selfie, setSelfie] = useState<CapturedPhoto | null>(null);

  const documentReady = doc.upload.state === "done";
  const selfieReady = selfieUpload.upload.state === "done";

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <FormAlert state={state} />

      <ol className="grid gap-2 sm:grid-cols-3">
        {[
          { icon: Hash, title: "Matric number", body: "Exactly as on your ID card" },
          { icon: IdCard, title: "ID card photo", body: "Front of your LASU ID card" },
          { icon: Camera, title: "Live photo", body: "Taken now with your camera" },
        ].map((step, i) => (
          <li key={step.title} className="flex items-start gap-3 rounded-lg border border-border bg-surface-sunken/40 p-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
            <span>
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <step.icon className="size-3.5 text-primary" /> {step.title}
              </span>
              <span className="block text-xs text-muted-foreground">{step.body}</span>
            </span>
          </li>
        ))}
      </ol>

      <input type="hidden" name="documentType" value="id_card" />
      <TextField
        label="Matric number"
        name="matricNumber"
        required
        autoCapitalize="characters"
        placeholder="e.g. 210591001"
        defaultValue={v.matricNumber}
        error={e.matricNumber}
      />

      <input type="hidden" name="documentPublicId" value={doc.upload.state === "done" ? doc.upload.publicId : ""} />
      <PhotoDrop
        title="Front of your LASU ID card"
        hint="Your face, name and matric number must be clear. No glare."
        upload={doc.upload}
        onFile={(file) => void doc.send(file, file.name)}
        onClear={doc.reset}
        error={e.documentPublicId?.[0]}
      />

      <div className="space-y-1.5">
        <input type="hidden" name="selfiePublicId" value={selfieUpload.upload.state === "done" ? selfieUpload.upload.publicId : ""} />
        <FaceCapture
          label="Live photo of you"
          hint="Taken now with your camera, not uploaded. Same person as the ID card, good light, no cap or sunglasses."
          value={selfie}
          maxSize={1000}
          liveOnly
          onChange={(photo) => {
            setSelfie(photo);
            if (photo) void selfieUpload.send(photo.blob, "live-photo.jpg", 1000);
            else selfieUpload.reset();
          }}
          error={selfieUpload.upload.state === "error" ? selfieUpload.upload.message : !selfie ? e.selfiePublicId?.[0] : undefined}
        />
        {selfieUpload.upload.state === "uploading" && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" /> Uploading live photo… {selfieUpload.upload.progress}%
          </p>
        )}
      </div>

      <div className="flex justify-end">
        <SubmitButton disabled={!documentReady || !selfieReady} pendingLabel="Submitting…">
          Submit for review
        </SubmitButton>
      </div>
    </form>
  );
}

function PhotoDrop({
  title,
  hint,
  upload,
  onFile,
  onClear,
  error,
}: {
  title: string;
  hint: string;
  upload: UploadState;
  onFile: (file: File) => void;
  onClear: () => void;
  error?: string;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{title}</p>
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
            onClick={onClear}
            className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Choose a different photo"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-input bg-surface-sunken/50 px-4 py-7 text-center transition-colors hover:border-primary/50 hover:bg-brand-tint/40 focus-within:ring-3 focus-within:ring-ring/20">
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
              <span className="text-xs text-muted-foreground">{hint}</span>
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
              if (file) onFile(file);
            }}
          />
        </label>
      )}
      {upload.state === "error" && <p className="text-xs font-medium text-destructive">{upload.message}</p>}
      {error && upload.state !== "done" && <p className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}
