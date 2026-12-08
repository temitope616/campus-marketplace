"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

const TRIGGER = 72;

/**
 * Pull-to-refresh for phones: pull down at the top of any page to reload its data
 * (router.refresh — keeps your place and state, no full page reload).
 */
export function PullToRefresh() {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    let startY = 0;
    let pulling = false;
    let distance = 0;
    const set = (px: number) => {
      const el = ref.current;
      if (!el) return;
      el.style.setProperty("--pull", `${px}px`);
      el.style.setProperty("--pull-n", String(Math.min(px / TRIGGER, 1)));
    };
    const onStart = (e: TouchEvent) => {
      if (window.scrollY > 0 || e.touches.length !== 1) return;
      // Don't hijack drags that start inside scrollable or interactive areas.
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [role=dialog], [data-no-ptr]")) return;
      startY = e.touches[0].clientY;
      pulling = true;
      distance = 0;
    };
    const onMove = (e: TouchEvent) => {
      if (!pulling) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0 || window.scrollY > 0) {
        distance = 0;
        set(0);
        return;
      }
      distance = Math.min(dy * 0.5, 110); // resistance
      set(distance);
    };
    const onEnd = () => {
      if (!pulling) return;
      pulling = false;
      const el = ref.current;
      if (distance >= TRIGGER && el) {
        el.dataset.loading = "true";
        set(TRIGGER);
        router.refresh();
        window.setTimeout(() => {
          delete el.dataset.loading;
          set(0);
        }, 900);
      } else set(0);
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [router]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="cc-ptr group pointer-events-none fixed top-3 left-1/2 z-50 flex size-10 items-center justify-center rounded-full border border-border bg-card text-primary shadow-raised transition-[transform,opacity] duration-200 md:hidden"
    >
      <RefreshCw className="size-4 group-data-[loading=true]:animate-spin" />
    </div>
  );
}
