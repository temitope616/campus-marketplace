"use client";

import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { ListingImage } from "./listing-image";
import { ZoomViewer } from "./zoom-viewer";

/** Swipeable on phones (scroll-snap), arrows + thumbnails on larger screens. */
export function ImageGallery({ images, title, sold }: { images: { publicId: string }[]; title: string; sold?: boolean }) {
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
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
            <button
              type="button"
              key={img.publicId}
              onClick={() => setViewer(i)}
              onPointerMove={(e) => {
                if (e.pointerType !== "mouse") return;
                const r = e.currentTarget.getBoundingClientRect();
                e.currentTarget.style.setProperty("--zx", `${((e.clientX - r.left) / r.width) * 100}%`);
                e.currentTarget.style.setProperty("--zy", `${((e.clientY - r.top) / r.height) * 100}%`);
              }}
              className="group/zoom relative h-full w-full shrink-0 cursor-zoom-in snap-center overflow-hidden outline-none focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-inset"
              aria-label={`Open photo ${i + 1} of ${images.length} full screen`}
            >
              <ListingImage
                publicId={img.publicId}
                alt={i === 0 ? title : `${title} — photo ${i + 1}`}
                sizes="(min-width: 1024px) 640px, 100vw"
                priority={i === 0}
                className={cn(
                  "object-contain [transform-origin:var(--zx,50%)_var(--zy,50%)] transition-transform duration-500 ease-out [@media(hover:hover)]:group-hover/zoom:scale-[1.6]",
                  sold && "opacity-70"
                )}
              />
            </button>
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

      {viewer !== null && (
        <ZoomViewer
          images={images}
          title={title}
          start={viewer}
          onClose={(i) => {
            setViewer(null);
            go(i);
          }}
        />
      )}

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
