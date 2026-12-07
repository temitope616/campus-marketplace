"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const W = 64;
const H = 26;
const SHADES = " .,-~:;=!*#$@";

/** One frame of a spinning torus (the classic "donut" algorithm), as text. */
function renderFrame(a: number, b: number): string {
  const out = new Array<string>(W * H).fill(" ");
  const z = new Float32Array(W * H);
  const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b);
  for (let j = 0; j < 6.28; j += 0.09) {
    const ct = Math.cos(j), st = Math.sin(j);
    for (let i = 0; i < 6.28; i += 0.03) {
      const sp = Math.sin(i), cp = Math.cos(i);
      const h = ct + 2.2; // ring radius
      const d = 1 / (sp * h * sA + st * cA + 5);
      const t = sp * h * cA - st * sA;
      const x = Math.floor(W / 2 + 26 * d * (cp * h * cB - t * sB));
      const y = Math.floor(H / 2 + 12 * d * (cp * h * sB + t * cB));
      const o = x + W * y;
      const n = Math.floor(8 * ((st * sA - sp * ct * cA) * cB - sp * ct * sA - st * cA - cp * ct * sB));
      if (y >= 0 && y < H && x >= 0 && x < W && d > z[o]) {
        z[o] = d;
        out[o] = SHADES[Math.max(0, Math.min(SHADES.length - 1, n + 1))];
      }
    }
  }
  let s = "";
  for (let r = 0; r < H; r++) s += out.slice(r * W, r * W + W).join("") + "\n";
  return s;
}

/**
 * ASCII animation: a slowly turning ring — "cycle" — drawn in characters.
 * Runs at ~24fps only while visible; a still frame for reduced-motion users.
 */
export function AsciiCycle({ className }: { className?: string }) {
  const ref = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let a = 0.9;
    let b = 0.4;
    el.textContent = renderFrame(a, b);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    let last = 0;
    let visible = false;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 42) return;
      last = now;
      a += 0.035;
      b += 0.018;
      el.textContent = renderFrame(a, b);
    };
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !visible) {
        visible = true;
        raf = requestAnimationFrame(tick);
      } else if (!entry.isIntersecting && visible) {
        visible = false;
        cancelAnimationFrame(raf);
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <pre
      ref={ref}
      aria-hidden="true"
      className={cn("pointer-events-none font-mono text-[7.5px] leading-[1.05] tracking-[0.05em] text-primary/80 select-none sm:text-[10px]", className)}
    />
  );
}
