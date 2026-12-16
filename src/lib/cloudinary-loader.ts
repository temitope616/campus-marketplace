/**
 * next/image loader: serves resized, compressed images straight from Cloudinary
 * (WebP/AVIF chosen automatically per browser). `src` is a Cloudinary public_id.
 * Full URLs are returned unchanged.
 */
import { CLOUDINARY_CLOUD_NAME } from "./cloudinary-cloud";

export default function cloudinaryLoader({ src, width, quality }: { src: string; width: number; quality?: number }) {
  if (/^(https?:|data:|blob:|\/)/.test(src)) return src;
  const cloud = CLOUDINARY_CLOUD_NAME;
  const q = quality ? `q_${quality}` : "q_auto";
  return `https://res.cloudinary.com/${cloud}/image/upload/f_auto,${q},c_limit,w_${width}/${src}`;
}
