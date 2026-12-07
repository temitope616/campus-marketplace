"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * 3D parallax panel. Tilts gently towards the pointer (max ~7°); children marked
 * with `.cc-depth` sit at different depths (style --z) so they move at different
 * speeds — a parallax "exploded view". Touch devices and reduced-motion users get
 * a flat, still panel.
 */
export function TiltPanel({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  // Exploded view on scroll (works on phones too): 0 while the panel is fully on screen,
  // rising to 1 as it scrolls up and out. Only listens while the panel is near the viewport.
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const progress = Math.min(Math.max(-r.top / (r.height * 0.9), 0), 1);
      el.style.setProperty("--spread", progress.toFixed(3));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) window.addEventListener("scroll", onScroll, { passive: true });
      else window.removeEventListener("scroll", onScroll);
    });
    io.observe(el);
    update();
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--ry", `${(px * 14).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-py * 10).toFixed(2)}deg`);
      el.style.setProperty("--gx", `${((px + 0.5) * 100).toFixed(1)}%`);
      el.style.setProperty("--gy", `${((py + 0.5) * 100).toFixed(1)}%`);
    });
  }

  function onLeave() {
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(frame.current);
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }

  return (
    <div className="cc-tilt-stage">
      <div ref={ref} onPointerMove={onMove} onPointerLeave={onLeave} className={cn("cc-tilt", className)}>
        {children}
      </div>
    </div>
  );
}
