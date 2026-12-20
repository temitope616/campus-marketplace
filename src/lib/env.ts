import "server-only";
import { CLOUDINARY_CLOUD_NAME } from "./cloudinary-cloud";

/** Read a required server environment variable, with a helpful error if missing. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}. See .env.example.`);
  }
  return value;
}

export function getSiteUrl(): string {
  // On Vercel, fall back to the production domain Vercel provides automatically, never to localhost.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return (process.env.NEXT_PUBLIC_SITE_URL || process.env.BETTER_AUTH_URL || (vercel ? `https://${vercel}` : "http://localhost:3000")).replace(
    /\/$/,
    ""
  );
}

export const isProduction = process.env.NODE_ENV === "production";

export function isEmailConfigured(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASSWORD);
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}
