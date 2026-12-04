"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, X } from "lucide-react";
import { toast } from "sonner";
import { uploadImage } from "@/lib/client-upload";
import { cn } from "@/lib/utils";
import { ListingImage } from "./listing-image";

export type Photo = { key: string; publicId?: string; preview?: string; progress?: number; error?: string };

/**
 * Multi-photo uploader for listings: uploads straight away (compressed),
 * reorder with arrows, first photo is the cover.
 */
export function PhotoUploader({
  photos,
  onChange,
  max,
  error,
}: {
  photos: Photo[];
  onChange: (update: (prev: Photo[]) => Photo[]) => void;
  max: number;
  error?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const uploading = photos.some((p) => !p.publicId && !p.error);

  async function addFiles(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    const room = max - photos.length;
    if (list.length > room) toast.info(`You can add ${room} more photo${room === 1 ? "" : "s"}.`);
    for (const file of list.slice(0, Math.max(0, room))) {
      const key = crypto.randomUUID();
      const preview = URL.createObjectURL(file);
      onChange((prev) => [...prev, { key, preview, progress: 0 }]);
      void uploadImage("listing", file, {
        maxSize: 1600,
        onProgress: (progress) => onChange((prev) => prev.map((p) => (p.key === key ? { ...p, progress } : p))),
      }).then((res) => {
        onChange((prev) =>
          prev.map((p) => (p.key === key ? (res.ok ? { ...p, publicId: res.publicId, progress: 100 } : { ...p, error: res.error }) : p))
        );
        if (!res.ok) toast.error(res.error);
      });
    }
  }

  function move(index: number, delta: number) {
    onChange((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(index + delta, 0, item);
      return next;
    });
  }

  return (
    <div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {photos.map((photo, i) => (
          <li key={photo.key} className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted">
            {photo.preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- local preview of the user's own file
              <img src={photo.preview} alt="" className="size-full object-cover" />
            ) : (
              <ListingImage publicId={photo.publicId ?? null} alt="" sizes="160px" />
            )}

            {!photo.publicId && !photo.error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-foreground/50 text-xs font-medium text-white">
                <Loader2 className="size-5 animate-spin" />
                {photo.progress ? `${photo.progress}%` : "Preparing…"}
              </div>
            )}
            {photo.error && (
              <div className="absolute inset-0 flex items-center justify-center bg-destructive/80 p-2 text-center text-xs font-medium text-white">
                Upload failed
              </div>
            )}

            {i === 0 && photo.publicId && (
              <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-foreground/80 px-1.5 py-0.5 text-[0.6875rem] font-semibold text-background">
                <Star className="size-3" /> Cover
              </span>
            )}

            <button
              type="button"
              onClick={() => onChange((prev) => prev.filter((p) => p.key !== photo.key))}
              className="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-foreground/75 text-background hover:bg-foreground"
              aria-label={`Remove photo ${i + 1}`}
            >
              <X className="size-4" />
            </button>
            {photo.publicId && photos.length > 1 && (
              <div className="absolute right-1.5 bottom-1.5 flex gap-1">
                {i > 0 && (
                  <button type="button" onClick={() => move(i, -1)} className="flex size-7 items-center justify-center rounded-full bg-card/90 shadow-card" aria-label={`Move photo ${i + 1} earlier`}>
                    <ArrowLeft className="size-3.5" />
                  </button>
                )}
                {i < photos.length - 1 && (
                  <button type="button" onClick={() => move(i, 1)} className="flex size-7 items-center justify-center rounded-full bg-card/90 shadow-card" aria-label={`Move photo ${i + 1} later`}>
                    <ArrowRight className="size-3.5" />
                  </button>
                )}
              </div>
            )}
          </li>
        ))}

        {photos.length < max && (
          <li className="aspect-square">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void addFiles(e.dataTransfer.files);
              }}
              className={cn(
                "flex size-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed text-center transition-colors focus-within:ring-3 focus-within:ring-ring/25",
                dragging ? "border-primary bg-brand-tint" : "border-input hover:border-primary/60 hover:bg-brand-tint/40",
                error && photos.length === 0 && "border-destructive/60"
              )}
            >
              <ImagePlus className="size-6 text-primary" aria-hidden="true" />
              <span className="px-2 text-xs font-medium">{photos.length === 0 ? "Add photos" : "Add more"}</span>
              <span className="text-[0.6875rem] text-muted-foreground tabular">
                {photos.length}/{max}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={(e) => {
                  if (e.target.files) void addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </li>
        )}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        {uploading ? "Uploading… you can keep filling the form." : "Clear photos in good light sell faster. The first photo is the cover."}
      </p>
      {error && <p className="mt-1 text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}
