"use client";

import { useState } from "react";
import { ImageOff, Maximize2, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Photo = { url: string | null; label: string; wide?: boolean; gone?: boolean };

/** Verification photos side by side; tap one to inspect it full screen (zoom + rotate). */
export function PhotoViewer({ photos }: { photos: Photo[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [turn, setTurn] = useState(0);
  const current = open === null ? null : photos[open];

  function show(i: number) {
    setZoom(1);
    setTurn(0);
    setOpen(i);
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.5fr_1fr_1fr]">
        {photos.map((p, i) => (
          <figure key={p.label} className={cn("min-w-0", p.wide && "col-span-2 sm:col-span-1")}>
            {p.url ? (
              <button
                type="button"
                onClick={() => show(i)}
                className="group relative block aspect-[4/3] w-full overflow-hidden rounded-xl border border-border bg-muted focus-visible:ring-3 focus-visible:ring-ring/30"
                aria-label={`View ${p.label} full screen`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- signed, expiring private URL */}
                <img src={p.url} alt={p.label} className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-foreground/75 px-2 py-1 text-xs font-medium text-background">
                  <Maximize2 className="size-3" /> View
                </span>
              </button>
            ) : (
              <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-muted/60 p-3 text-center text-xs text-muted-foreground">
                <ImageOff className="size-5" />
                {p.gone ? "Deleted after review" : "No photo"}
              </div>
            )}
            <figcaption className="mt-1.5 truncate text-center text-xs font-medium text-muted-foreground">{p.label}</figcaption>
          </figure>
        ))}
      </div>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-[96vw] gap-3 p-3 sm:max-w-[min(96vw,64rem)] sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
            <DialogTitle className="text-base">{current?.label}</DialogTitle>
            <div className="flex gap-1">
              {photos.map((p, i) =>
                p.url ? (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => show(i)}
                    className={cn("rounded-md px-2 py-1 text-xs font-medium", i === open ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-secondary")}
                  >
                    {p.label.split(" (")[0]}
                  </button>
                ) : null
              )}
            </div>
          </div>
          <div className="relative flex h-[70dvh] items-center justify-center overflow-auto rounded-lg bg-black/90">
            {current?.url && (
              // eslint-disable-next-line @next/next/no-img-element -- signed, expiring private URL
              <img
                src={current.url}
                alt={current.label}
                style={{ transform: `scale(${zoom}) rotate(${turn}deg)` }}
                className="max-h-full max-w-full object-contain transition-transform duration-200"
              />
            )}
          </div>
          <div className="flex justify-center gap-2">
            <Tool label="Zoom out" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} icon={ZoomOut} />
            <span className="flex min-w-14 items-center justify-center text-sm tabular">{Math.round(zoom * 100)}%</span>
            <Tool label="Zoom in" onClick={() => setZoom((z) => Math.min(4, z + 0.5))} icon={ZoomIn} />
            <Tool label="Rotate" onClick={() => setTurn((t) => (t + 90) % 360)} icon={RotateCw} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Tool({ label, onClick, icon: Icon }: { label: string; onClick: () => void; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="flex size-9 items-center justify-center rounded-lg border border-border hover:bg-muted">
      <Icon className="size-4" />
    </button>
  );
}
