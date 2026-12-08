"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { ListingImage } from "./listing-image";

type Pt = { x: number; y: number };

/**
 * Full-screen photo viewer.
 * Phones: pinch to zoom, double-tap to zoom, drag to pan, swipe sideways for the next photo, swipe down to close.
 * Desktop: double-click or scroll wheel to zoom, arrow keys, Esc to close.
 */
export function ZoomViewer({ images, title, start, onClose }: { images: { publicId: string }[]; title: string; start: number; onClose: (index: number) => void }) {
  const [index, setIndex] = useState(start);
  const stage = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLDivElement>(null);
  const t = useRef({ s: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, Pt>());
  const pinch = useRef<{ d: number; s: number } | null>(null);
  const drag = useRef<{ start: Pt; base: { x: number; y: number } } | null>(null);
  const lastTap = useRef<{ time: number; p: Pt } | null>(null);

  const apply = useCallback((animate = false) => {
    const el = img.current;
    if (!el) return;
    el.style.transition = animate ? "transform 0.35s cubic-bezier(0.22,1,0.36,1)" : "none";
    el.style.transform = `translate3d(${t.current.x}px, ${t.current.y}px, 0) scale(${t.current.s})`;
    if (stage.current) stage.current.style.setProperty("--fade", String(t.current.s === 1 ? Math.max(0.35, 1 - Math.abs(t.current.y) / 400) : 1));
  }, []);

  const resetZoom = useCallback(() => {
    t.current = { s: 1, x: 0, y: 0 };
    apply(true);
  }, [apply]);

  const go = useCallback(
    (dir: number) => {
      setIndex((i) => (i + dir + images.length) % images.length);
      t.current = { s: 1, x: 0, y: 0 };
      apply(false);
    },
    [images.length, apply]
  );

  const zoomAt = useCallback(
    (p: Pt, s: number) => {
      const r = stage.current!.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      t.current = s <= 1 ? { s: 1, x: 0, y: 0 } : { s, x: (p.x - cx) * (1 - s), y: (p.y - cy) * (1 - s) };
      apply(true);
    },
    [apply]
  );

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(index);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [go, index, onClose]);

  function onPointerDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), s: t.current.s };
      drag.current = null;
    } else {
      drag.current = { start: { x: e.clientX, y: e.clientY }, base: { x: t.current.x, y: t.current.y } };
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const s = Math.min(4, Math.max(1, (pinch.current.s * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.d));
      t.current.s = s;
      if (s === 1) t.current.x = t.current.y = 0;
      apply();
    } else if (drag.current) {
      const dx = e.clientX - drag.current.start.x;
      const dy = e.clientY - drag.current.start.y;
      if (t.current.s > 1) {
        t.current.x = drag.current.base.x + dx;
        t.current.y = drag.current.base.y + dy;
      } else {
        // not zoomed: follow the finger for swipe-to-next / swipe-down-to-close
        if (Math.abs(dx) > Math.abs(dy)) {
          t.current.x = dx;
          t.current.y = 0;
        } else {
          t.current.x = 0;
          t.current.y = Math.max(0, dy);
        }
      }
      apply();
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    const start = drag.current?.start;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size > 0) return;

    const p = { x: e.clientX, y: e.clientY };
    const moved = start ? Math.hypot(p.x - start.x, p.y - start.y) : 0;
    drag.current = null;

    if (moved < 10) {
      const now = performance.now();
      if (lastTap.current && now - lastTap.current.time < 300 && Math.hypot(p.x - lastTap.current.p.x, p.y - lastTap.current.p.y) < 30) {
        zoomAt(p, t.current.s > 1 ? 1 : 2.5);
        lastTap.current = null;
      } else lastTap.current = { time: now, p };
      return;
    }
    if (t.current.s === 1) {
      if (t.current.y > 110) return onClose(index);
      if (t.current.x < -70 && images.length > 1) return go(1);
      if (t.current.x > 70 && images.length > 1) return go(-1);
      resetZoom();
    }
  }

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photos of ${title}`}
      data-no-ptr
      className="cc-viewer fixed inset-0 z-[90] flex flex-col text-white"
      style={{ backgroundColor: "rgb(0 0 0 / calc(var(--fade, 1) * 0.94))" }}
      ref={stage}
    >
      <div className="flex items-center justify-between p-3">
        <span className="rounded-full bg-white/10 px-3 py-1 text-sm tabular">
          {index + 1} / {images.length}
        </span>
        <button type="button" onClick={() => onClose(index)} aria-label="Close photos" className="cc-press flex size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20">
          <X className="size-5" />
        </button>
      </div>

      <div
        className="relative flex-1 touch-none overflow-hidden select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => zoomAt({ x: e.clientX, y: e.clientY }, t.current.s > 1 ? 1 : 2.5)}
        onWheel={(e) => {
          const s = Math.min(4, Math.max(1, t.current.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
          zoomAt({ x: e.clientX, y: e.clientY }, s);
        }}
      >
        <div ref={img} className="absolute inset-0 will-change-transform">
          <ListingImage key={images[index].publicId} publicId={images[index].publicId} alt={`${title} — photo ${index + 1}`} sizes="100vw" className="cc-viewer-img object-contain" />
        </div>
      </div>

      {images.length > 1 && (
        <>
          <button type="button" onClick={() => go(-1)} aria-label="Previous photo" className="absolute top-1/2 left-3 hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 md:flex">
            <ChevronLeft className="size-6" />
          </button>
          <button type="button" onClick={() => go(1)} aria-label="Next photo" className="absolute top-1/2 right-3 hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 md:flex">
            <ChevronRight className="size-6" />
          </button>
        </>
      )}
      <p className="pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-xs text-white/55">Pinch or double-tap to zoom · swipe down to close</p>
    </div>,
    document.body
  );
}
