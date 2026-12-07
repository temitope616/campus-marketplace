"use client";

/**
 * "Dither explosion": a short burst of square pixels in a 4×4 Bayer-dithered
 * pattern, used only for real success moments (payment released, deposit
 * confirmed, listing submitted). ~800ms, then the canvas removes itself.
 * Does nothing for people who prefer reduced motion.
 */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function reducedMotion() {
  return typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ditherBurst(origin?: { x: number; y: number } | Element | null) {
  if (reducedMotion()) return;

  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;
  if (origin instanceof Element) {
    const r = origin.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  } else if (origin) {
    ({ x, y } = origin);
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "100" });
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas.remove();
  ctx.scale(dpr, dpr);

  const styles = getComputedStyle(document.documentElement);
  const colors = [styles.getPropertyValue("--primary").trim() || "#146c46", styles.getPropertyValue("--panel-accent").trim() || "#9fd7b7", "#f2b84b"];

  const cell = 6;
  type P = { x: number; y: number; vx: number; vy: number; threshold: number; color: string; size: number };
  const particles: P[] = [];
  const count = window.innerWidth < 640 ? 70 : 120;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.5 + Math.random() * 6;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      threshold: BAYER[i % 16] / 16,
      color: colors[i % colors.length],
      size: cell * (0.6 + Math.random() * 0.6),
    });
  }

  const start = performance.now();
  const duration = 800;
  function frame(now: number) {
    const t = Math.min((now - start) / duration, 1);
    ctx!.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.94;
      p.vy = p.vy * 0.94 + 0.25;
      // Dither fade: each pixel disappears when progress passes its Bayer threshold.
      if (t > 1 - p.threshold * 0.9) continue;
      ctx!.fillStyle = p.color;
      ctx!.fillRect(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2, p.size, p.size);
    }
    if (t < 1) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}
