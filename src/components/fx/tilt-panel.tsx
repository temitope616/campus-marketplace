"use client";

import { useRef } from "react";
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
