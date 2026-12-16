/**
 * Cloudinary cloud name. Not a secret: it appears in every public image URL.
 * Built in as a fallback so images still load if the env variable is missing at build time.
 */
export const CLOUDINARY_CLOUD_NAME = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "ofnyatee";
