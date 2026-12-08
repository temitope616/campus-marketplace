"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Magnetic hover: the child drifts a few pixels toward the mouse, then springs back.
 * Mouse only — on touch the child gets press feedback (.cc-press) instead.
 */
export function Magnetic({ children, className, strength = 0.25 }: { children: React.ReactNode; className?: string; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  return (
    <span
      ref={ref}
      className={cn("cc-press inline-flex transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform", className)}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const el = ref.current!;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * strength;
        const y = (e.clientY - r.top - r.height / 2) * strength;
        el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      }}
      onPointerLeave={() => {
        if (ref.current) ref.current.style.transform = "";
      }}
    >
      {children}
    </span>
  );
}

/** Splits text into words that rise in one after another (CSS: .cc-words). */
export function Words({ text, offset = 0 }: { text: string; offset?: number }) {
  const words = text.split(" ");
  return (
    <span className="cc-words">
      {words.map((w, i) => (
        <span key={i} style={{ "--w": i + offset } as React.CSSProperties}>
          {w}
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </span>
  );
}
