/**
 * Browser-side image helpers: shrink photos before upload (saves students' data),
 * then upload to Cloudinary using a signature from our server.
 */
import { signUploadAction } from "@/features/uploads/actions";
import type { UploadKind } from "@/lib/cloudinary";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const MAX_INPUT_BYTES = 15 * 1024 * 1024; // phone cameras can produce large originals

/** Resize to fit within `maxSize` px and re-encode as JPEG. */
export async function compressImage(file: File, maxSize = 1600, quality = 0.82): Promise<Blob> {
  if (file.type && !ACCEPTED.includes(file.type)) {
    throw new Error("Please choose a JPG, PNG or WebP photo.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("That photo is too large. Choose one under 15 MB.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("We couldn't open that photo. Try a JPG or PNG instead.");
  }

  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't process the image.");
  ctx.fillStyle = "#ffffff"; // flatten transparent PNGs onto white
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("Your browser couldn't process the image.");
  return blob;
}

export type UploadResult = { ok: true; publicId: string } | { ok: false; error: string };

/** Compress, get a signed upload from our server, and send the file to Cloudinary. */
export async function uploadImage(
  kind: UploadKind,
  file: File,
  options: { maxSize?: number; onProgress?: (percent: number) => void } = {}
): Promise<UploadResult> {
  let blob: Blob;
  try {
    blob = await compressImage(file, options.maxSize);
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }

  const signed = await signUploadAction(kind);
  if (!signed.ok) return signed;
  if (blob.size > signed.upload.maxBytes) {
    return { ok: false, error: "That photo is still too large after compression. Try a smaller one." };
  }

  const body = new FormData();
  for (const [key, value] of Object.entries(signed.upload.fields)) body.append(key, value);
  body.append("file", blob, "upload.jpg");

  return new Promise<UploadResult>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", signed.upload.uploadUrl);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) options.onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ ok: true, publicId: signed.upload.publicId });
      } else {
        resolve({ ok: false, error: "Upload failed. Check your connection and try again." });
      }
    };
    xhr.onerror = () => resolve({ ok: false, error: "Upload failed. Check your connection and try again." });
    xhr.send(body);
  });
}
