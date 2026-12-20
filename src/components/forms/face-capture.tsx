"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, Loader2, RotateCcw, Upload, X } from "lucide-react";
import { compressImage } from "@/lib/client-upload";
import { Button } from "@/components/ui/button";

export type CapturedPhoto = { blob: Blob; url: string };

/**
 * Take a face photo: phones open the front camera directly, laptops use the webcam,
 * and anyone can upload a photo instead. Output is a small JPEG (fits in a form post).
 */
export function FaceCapture({
  value,
  onChange,
  error,
  label = "Your face photo",
  hint = "Face the camera in good light. No sunglasses, cap or face mask.",
  maxSize = 720,
  liveOnly = false,
}: {
  value: CapturedPhoto | null;
  onChange: (photo: CapturedPhoto | null) => void;
  error?: string;
  label?: string;
  hint?: string;
  maxSize?: number;
  /** Camera only: hide the "Upload photo" option so the photo is taken live. */
  liveOnly?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [webcam, setWebcam] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setWebcam(false);
  }
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  async function acceptFile(file: File) {
    setBusy(true);
    setProblem(null);
    try {
      const blob = await compressImage(file, maxSize, 0.8);
      if (value) URL.revokeObjectURL(value.url);
      onChange({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function startWebcam() {
    setProblem(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 } }, audio: false });
      streamRef.current = stream;
      setWebcam(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setProblem("We couldn't open your camera. Allow camera access, or upload a photo instead.");
    }
  }

  function snap() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      stopCamera();
      if (blob) void acceptFile(new File([blob], "selfie.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.9);
  }

  const isPhone = useSyncExternalStore(noop, () => window.matchMedia("(pointer: coarse)").matches, () => false);
  const canWebcam = useSyncExternalStore(noop, () => Boolean(navigator.mediaDevices?.getUserMedia), () => true);

  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>

      {value ? (
        <div className="flex items-center gap-3 rounded-lg border border-border p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the user's own photo */}
          <img src={value.url} alt="Your face photo" className="size-20 rounded-full object-cover ring-2 ring-primary/30" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Photo ready</p>
            <p className="text-xs text-muted-foreground">Only CampusCycle admins can see it.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              URL.revokeObjectURL(value.url);
              onChange(null);
            }}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <RotateCcw className="size-3.5" /> Retake
          </button>
        </div>
      ) : webcam ? (
        <div className="space-y-2">
          <div className="relative mx-auto aspect-[3/4] w-full max-w-xs overflow-hidden rounded-xl bg-black">
            <video ref={videoRef} playsInline muted className="size-full -scale-x-100 object-cover" />
            <div aria-hidden className="pointer-events-none absolute inset-[12%_18%] rounded-[50%] border-2 border-dashed border-white/70" />
          </div>
          <div className="flex justify-center gap-2">
            <Button type="button" onClick={snap}>
              <Camera className="size-4" /> Take photo
            </Button>
            <Button type="button" variant="outline" onClick={stopCamera} aria-label="Close camera">
              <X className="size-4" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-input bg-surface-sunken/50 px-4 py-6 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-brand-tint text-primary">
            {busy ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
          </span>
          <div className="flex flex-wrap justify-center gap-2">
            {isPhone || !canWebcam ? (
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground focus-within:ring-3 focus-within:ring-ring/30">
                <Camera className="size-4" /> Take selfie
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="sr-only"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void acceptFile(file);
                  }}
                />
              </label>
            ) : (
              <Button type="button" onClick={startWebcam} disabled={busy}>
                <Camera className="size-4" /> Open camera
              </Button>
            )}
            {!liveOnly && (
            <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-card px-3 text-sm font-medium hover:bg-muted focus-within:ring-3 focus-within:ring-ring/30">
              <Upload className="size-4" /> Upload photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void acceptFile(file);
                }}
              />
            </label>
            )}
          </div>
          <span className="text-xs text-muted-foreground">{hint}</span>
        </div>
      )}
      {(problem || error) && <p className="text-xs font-medium text-destructive">{problem ?? error}</p>}
    </div>
  );
}
const noop = () => () => {};
