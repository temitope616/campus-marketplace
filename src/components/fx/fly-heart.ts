"use client";

import { reducedMotion } from "./dither-burst";

/**
 * "Add to saved" flight: a small heart arcs from the button to the Saved tab
 * (bottom nav on phones) or the account menu (desktop), which then bounces.
 * Web Animations API — transforms only, removed when done.
 */
export function flyHeart(from: Element) {
  if (reducedMotion()) return;
  const target = [...document.querySelectorAll<HTMLElement>("[data-fly-target]")].find((el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0);
  if (!target) return;

  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const sx = a.left + a.width / 2;
  const sy = a.top + a.height / 2;
  const dx = b.left + b.width / 2 - sx;
  const dy = b.top + b.height / 2 - sy;

  const heart = document.createElement("div");
  heart.setAttribute("aria-hidden", "true");
  heart.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M12 21s-7.5-4.6-10-9.3C.4 8.4 2.2 4.5 6 4.1c2.1-.2 3.9.9 6 3 2.1-2.1 3.9-3.2 6-3 3.8.4 5.6 4.3 4 7.6C19.5 16.4 12 21 12 21z"/></svg>';
  Object.assign(heart.style, {
    position: "fixed",
    left: `${sx - 11}px`,
    top: `${sy - 11}px`,
    zIndex: "100",
    pointerEvents: "none",
    color: "var(--destructive)",
    filter: "drop-shadow(0 4px 8px rgb(0 0 0 / 0.2))",
  });
  document.body.appendChild(heart);

  const lift = Math.min(-60, dy * 0.3 - 80); // arc upward first
  const anim = heart.animate(
    [
      { transform: "translate(0, 0) scale(0.6)", opacity: 0 },
      { transform: "translate(0, -10px) scale(1.25)", opacity: 1, offset: 0.15 },
      { transform: `translate(${dx * 0.5}px, ${lift}px) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.45)`, opacity: 0.4 },
    ],
    { duration: 750, easing: "cubic-bezier(0.45, 0, 0.25, 1)" }
  );
  anim.onfinish = () => {
    heart.remove();
    target.classList.remove("cc-bounce");
    void target.offsetWidth; // restart the animation
    target.classList.add("cc-bounce");
    window.setTimeout(() => target.classList.remove("cc-bounce"), 600);
  };
}
