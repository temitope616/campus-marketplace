"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

type P = { x: number; y: number; tx: number; ty: number; vx: number; vy: number; r: number };

/**
 * Particle portrait: a word drawn with small particles that drift into place,
 * scatter away from the mouse and settle back. Pauses when hidden; reduced-motion
 * users see the particles already in place, without movement.
 */
export function ParticlePortrait({ text, className }: { text: string; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const color = getComputedStyle(canvas).color;
    let particles: P[] = [];
    let w = 0;
    let h = 0;
    const mouse = { x: -9999, y: -9999 };

    function build() {
      const rect = canvas!.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas!.width = w * dpr;
      canvas!.height = h * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Draw the word off-screen, then sample its pixels as particle targets.
      const off = document.createElement("canvas");
      off.width = Math.ceil(w);
      off.height = Math.ceil(h);
      const o = off.getContext("2d")!;
      const font = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "sans-serif";
      let size = h * 0.62;
      o.font = `600 ${size}px ${font}`;
      const measured = o.measureText(text).width;
      if (measured > w * 0.94) size *= (w * 0.94) / measured;
      o.font = `600 ${size}px ${font}`;
      o.textBaseline = "middle";
      o.fillStyle = "#fff";
      o.fillText(text, 0, h / 2);
      const data = o.getImageData(0, 0, off.width, off.height).data;
      const gap = w < 420 ? 4 : 5;
      const next: P[] = [];
      for (let y = 0; y < off.height; y += gap) {
        for (let x = 0; x < off.width; x += gap) {
          if (data[(y * off.width + x) * 4 + 3] > 128) {
            next.push({
              x: still ? x : Math.random() * w,
              y: still ? y : Math.random() * h,
              tx: x,
              ty: y,
              vx: 0,
              vy: 0,
              r: 1 + Math.random() * 0.9,
            });
          }
        }
      }
      particles = next;
    }

    function draw() {
      ctx!.clearRect(0, 0, w, h);
      ctx!.fillStyle = color;
      for (const p of particles) {
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx!.fill();
      }
    }

    let raf = 0;
    let running = false;
    function step() {
      raf = requestAnimationFrame(step);
      for (const p of particles) {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist2 = dx * dx + dy * dy;
        if (dist2 < 3600) {
          const f = (3600 - dist2) / 3600;
          const inv = 1 / Math.sqrt(dist2 || 1);
          p.vx += dx * inv * f * 2.2;
          p.vy += dy * inv * f * 2.2;
        }
        p.vx = (p.vx + (p.tx - p.x) * 0.045) * 0.84;
        p.vy = (p.vy + (p.ty - p.y) * 0.045) * 0.84;
        p.x += p.vx;
        p.y += p.vy;
      }
      draw();
    }

    // Wait for the display font so the word is sampled in the right typeface.
    void document.fonts.ready.then(() => {
      build();
      draw();
    });
    if (still) return;

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    };
    const onLeave = () => {
      mouse.x = mouse.y = -9999;
    };
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !running) {
        running = true;
        raf = requestAnimationFrame(step);
      } else if (!entry.isIntersecting && running) {
        running = false;
        cancelAnimationFrame(raf);
      }
    });
    const ro = new ResizeObserver(() => build());
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    io.observe(canvas);
    ro.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
    };
  }, [text]);

  return <canvas ref={canvasRef} aria-hidden="true" className={cn("block h-24 w-full text-panel-accent", className)} />;
}
