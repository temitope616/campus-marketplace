"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/shared/user-avatar";
import { removeAvatarAction, saveAvatarAction } from "@/features/profile/actions";
import { uploadImage } from "@/lib/client-upload";

export function AvatarUploader({
  name,
  image,
  uploadsEnabled,
}: {
  name: string;
  image: string | null;
  uploadsEnabled: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [progress, setProgress] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = progress !== null || pending;

  async function handleFile(file: File) {
    setProgress(0);
    const result = await uploadImage("avatar", file, { maxSize: 512, onProgress: setProgress });
    if (!result.ok) {
      setProgress(null);
      toast.error(result.error);
      return;
    }
    const saved = await saveAvatarAction(result.publicId);
    setProgress(null);
    if (saved.ok) {
      toast.success(saved.message);
      router.refresh();
    } else {
      toast.error(saved.error);
    }
  }

  function handleRemove() {
    startTransition(async () => {
      const result = await removeAvatarAction();
      if (result.ok) {
        toast.success(result.message);
        router.refresh();
      } else toast.error(result.error);
    });
  }

  return (
    <div className="flex items-center gap-4">
      <div className="relative">
        <UserAvatar name={name} image={image} className="size-16" />
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center rounded-full bg-foreground/50 text-xs font-medium text-white">
            {progress !== null && progress > 0 ? `${progress}%` : <Loader2 className="size-5 animate-spin" />}
          </div>
        )}
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!uploadsEnabled || busy}
            onClick={() => inputRef.current?.click()}
          >
            <Camera data-icon="inline-start" />
            {image ? "Change photo" : "Upload photo"}
          </Button>
          {image && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={handleRemove}>
              <Trash2 data-icon="inline-start" />
              Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {uploadsEnabled ? "A clear photo of your face helps buyers trust you. JPG, PNG or WebP." : "Photo uploads will be available soon."}
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void handleFile(file);
        }}
      />
    </div>
  );
}
