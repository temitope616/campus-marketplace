/**
 * Cloudinary helpers (server only).
 *
 * Upload flow:
 * 1. Server signs upload parameters, including the exact public_id (file path),
 *    so the browser cannot choose where a file goes or upload to another user's folder.
 * 2. Browser uploads directly to Cloudinary with that signature.
 * 3. Server re-checks the uploaded file (exists, right folder, format, size) before using it.
 *
 * Student ID documents use type "authenticated": they are NOT publicly viewable
 * and can only be opened through signed, expiring URLs generated for admins.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { CLOUDINARY_CLOUD_NAME } from "./cloudinary-cloud";
import { isCloudinaryConfigured, requireEnv } from "./env";

export const UPLOAD_KINDS = {
  avatar: { folder: "campuscycle/avatars", type: "upload", maxBytes: 2 * 1024 * 1024 },
  verification: { folder: "campuscycle/verifications", type: "authenticated", maxBytes: 5 * 1024 * 1024 },
  listing: { folder: "campuscycle/listings", type: "upload", maxBytes: 3 * 1024 * 1024 },
} as const;

export type UploadKind = keyof typeof UPLOAD_KINDS;

const ALLOWED_FORMATS = ["jpg", "jpeg", "png", "webp"];

function configure() {
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: requireEnv("CLOUDINARY_API_KEY"),
    api_secret: requireEnv("CLOUDINARY_API_SECRET"),
    secure: true,
  });
  return cloudinary;
}

export type SignedUpload = {
  uploadUrl: string;
  fields: Record<string, string>;
  publicId: string;
  maxBytes: number;
};

/** Create a one-time signed upload for this user. Valid for ~1 hour (Cloudinary rule). */
export function createSignedUpload(kind: UploadKind, userId: string): SignedUpload {
  const cl = configure();
  const spec = UPLOAD_KINDS[kind];
  const publicId = `${spec.folder}/${userId}/${randomUUID()}`;
  const params: Record<string, string> = {
    timestamp: String(Math.round(Date.now() / 1000)),
    public_id: publicId,
    allowed_formats: ALLOWED_FORMATS.join(","),
    ...(spec.type === "authenticated" ? { type: "authenticated" } : {}),
  };
  const signature = cl.utils.api_sign_request(params, requireEnv("CLOUDINARY_API_SECRET"));

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
    fields: { ...params, signature, api_key: requireEnv("CLOUDINARY_API_KEY") },
    publicId,
    maxBytes: spec.maxBytes,
  };
}

export type VerifiedAsset = { publicId: string; secureUrl: string; width: number; height: number; bytes: number };

/**
 * Confirm an uploaded file is genuine and acceptable before saving it.
 * Returns null (and deletes the file) if it fails any check.
 */
export async function verifyUploadedAsset(kind: UploadKind, userId: string, publicId: string): Promise<VerifiedAsset | null> {
  const spec = UPLOAD_KINDS[kind];
  if (!publicId.startsWith(`${spec.folder}/${userId}/`) || publicId.includes("..")) return null;

  const cl = configure();
  let resource: { public_id: string; secure_url: string; width: number; height: number; bytes: number; format: string };
  try {
    resource = await cl.api.resource(publicId, { type: spec.type, resource_type: "image" });
  } catch {
    return null; // not found
  }

  const valid =
    ALLOWED_FORMATS.includes(resource.format) &&
    resource.bytes <= spec.maxBytes &&
    resource.width >= 100 &&
    resource.height >= 100;

  if (!valid) {
    await deleteAsset(kind, publicId);
    return null;
  }
  return {
    publicId: resource.public_id,
    secureUrl: resource.secure_url,
    width: resource.width,
    height: resource.height,
    bytes: resource.bytes,
  };
}

/**
 * Server-side upload of a small PRIVATE image (used for the sign-up face photo,
 * where the user has no session yet). Returns the public_id, or null on failure.
 */
export async function uploadPrivateImage(bytes: Buffer, folder: string): Promise<string | null> {
  const cl = configure();
  try {
    const result = await cl.uploader.upload(`data:image/jpeg;base64,${bytes.toString("base64")}`, {
      public_id: `${UPLOAD_KINDS.verification.folder}/${folder}/${randomUUID()}`,
      type: "authenticated",
      resource_type: "image",
      allowed_formats: ALLOWED_FORMATS,
      overwrite: false,
    });
    return result.public_id;
  } catch (error) {
    console.error("Cloudinary private upload failed:", error);
    return null;
  }
}

export async function deleteAsset(kind: UploadKind, publicId: string): Promise<void> {
  try {
    await configure().uploader.destroy(publicId, { type: UPLOAD_KINDS[kind].type, invalidate: true });
  } catch (error) {
    console.error("Cloudinary delete failed:", error);
  }
}

/** Public delivery URL with resizing and automatic format (WebP/AVIF) for fast loading. */
export function imageUrl(publicId: string, opts: { width: number; height?: number; crop?: "fill" | "limit" }) {
  return configure().url(publicId, {
    secure: true,
    transformation: [
      { width: opts.width, height: opts.height, crop: opts.crop ?? "limit", gravity: opts.crop === "fill" ? "auto" : undefined },
      { fetch_format: "auto", quality: "auto" },
    ],
  });
}

/** Signed, expiring link for admins to view a private verification document. */
export function privateDocumentUrl(publicId: string, expiresInSeconds = 10 * 60): string {
  return configure().utils.private_download_url(publicId, "", {
    type: "authenticated",
    resource_type: "image",
    expires_at: Math.round(Date.now() / 1000) + expiresInSeconds,
  });
}

export { isCloudinaryConfigured };
