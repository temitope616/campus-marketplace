import Image from "next/image";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

/** Listing photo served (resized) by Cloudinary, with a neutral placeholder if missing. */
export function ListingImage({
  publicId,
  alt,
  sizes,
  priority,
  className,
}: {
  publicId: string | null;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  if (!publicId) {
    return (
      <div className={cn("flex size-full items-center justify-center bg-muted text-muted-foreground", className)}>
        <ImageOff className="size-6" aria-hidden="true" />
        <span className="sr-only">No photo</span>
      </div>
    );
  }
  return (
    <Image
      src={publicId}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className={cn("object-cover", className)}
    />
  );
}
