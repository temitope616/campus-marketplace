"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { ListingImage } from "./listing-image";

/** Swipeable on phones (scroll-snap), arrows + thumbnails on larger screens. */
export function ImageGallery({ images, title, sold }: { images: { publicId: string }[]; title: string; sold?: boolean }) {
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  if (images.length === 0) {
    return (
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-border">
        <ListingImage publicId={null} alt={title} sizes="100vw" />
      </div>
    );
  }

  function go(to: number) {
    const next = (to + images.length) % images.length;
    setIndex(next);
    const track = trackRef.current;
    if (track) track.scrollTo({ left: next * track.clientWidth, behavior: "smooth" });
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border border-border bg-muted">
        <div
          ref={trackRef}
          className="no-scrollbar flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto"
          onScroll={(event) => {
            const el = event.currentTarget;
            const i = Math.round(el.scrollLeft / el.clientWidth);
            if (i !== index) setIndex(i);
          }}
          aria-roledescription="carousel"
          aria-label={`Photos of ${title}`}
        >
          {images.map((img, i) => (
            <div key={img.publicId} className="relative h-full w-full shrink-0 snap-center" aria-label={`Photo ${i + 1} of ${images.length}`}>
              <ListingImage
                publicId={img.publicId}
                alt={i === 0 ? title : `${title} — photo ${i + 1}`}
                sizes="(min-width: 1024px) 640px, 100vw"
                priority={i === 0}
                className={cn("object-contain", sold && "opacity-70")}
              />
            </div>
          ))}
        </div>

        {sold && (
          <span className="absolute top-3 left-3 rounded-md bg-foreground px-2.5 py-1 text-xs font-semibold text-background">Sold</span>
        )}

        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(index - 1)}
              className="absolute top-1/2 left-2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 shadow-card hover:bg-card sm:flex"
              aria-label="Previous photo"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              className="absolute top-1/2 right-2 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full bg-card/90 shadow-card hover:bg-card sm:flex"
              aria-label="Next photo"
            >
              <ChevronRight className="size-5" />
            </button>
            <span className="absolute right-3 bottom-3 rounded-full bg-foreground/75 px-2.5 py-1 text-xs font-medium text-background tabular">
              {index + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {images.map((img, i) => (
            <button
              key={img.publicId}
              type="button"
              onClick={() => go(i)}
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === index}
              className={cn(
                "relative size-16 shrink-0 overflow-hidden rounded-lg border-2 transition-colors sm:size-20",
                i === index ? "border-primary" : "border-transparent opacity-70 hover:opacity-100"
              )}
            >
              <ListingImage publicId={img.publicId} alt="" sizes="80px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
