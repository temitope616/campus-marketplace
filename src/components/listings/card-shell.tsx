"use client";

import { useRef, useState } from "react";
import { Heart } from "lucide-react";
import { toast } from "sonner";
import { flyHeart } from "@/components/fx/fly-heart";
import { cn } from "@/lib/utils";
import { useFavourites } from "./favourites-provider";

const SAVE_AT = 90; // px of right swipe needed to save

/**
 * Interactive frame for product cards.
 *  - Mouse: gentle 3D tilt + light sheen following the cursor.
 *  - Touch: press-down feedback, and swipe right to save (heart flies to Saved).
 * Vertical scrolling is never blocked (touch-action: pan-y).
 */
export function CardShell({ productId, title, className, children }: { productId: string; title: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const { isSaved, toggle } = useFavourites();
  const gesture = useRef<{ x: number; y: number; id: number; axis: "x" | "y" | null; swiped: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  const setVars = (vars: Record<string, string>) => {
    const el = ref.current;
    if (el) for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  };
  const reset = () => setVars({ "--crx": "0deg", "--cry": "0deg", "--cdx": "0px", "--cs": "1", "--swipe": "0" });

  function onPointerMove(e: React.PointerEvent<HTMLElement>) {
    const el = ref.current;
    if (!el) return;
    if (e.pointerType === "mouse") {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      setVars({ "--cry": `${(px - 0.5) * 7}deg`, "--crx": `${(0.5 - py) * 7}deg`, "--mx": `${px * 100}%`, "--my": `${py * 100}%` });
      return;
    }
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.axis && Math.hypot(dx, dy) > 8) g.axis = Math.abs(dx) > Math.abs(dy) * 1.3 ? "x" : "y";
    if (g.axis === "x" && dx > 0) {
      g.swiped = true;
      setDragging(true);
      const d = Math.min(dx, 140);
      setVars({ "--cdx": `${d * 0.6}px`, "--swipe": `${Math.min(d / SAVE_AT, 1)}`, "--cs": "1" });
    } else if (g.axis === "y") {
      setVars({ "--cs": "1" });
    }
  }

  function onPointerDown(e: React.PointerEvent<HTMLElement>) {
    if (e.pointerType === "mouse") return;
    gesture.current = { x: e.clientX, y: e.clientY, id: e.pointerId, axis: null, swiped: false };
    setVars({ "--cs": "0.97" });
  }

  function onPointerUp(e: React.PointerEvent<HTMLElement>) {
    const g = gesture.current;
    if (g && g.id === e.pointerId && g.swiped) {
      const dx = e.clientX - g.x;
      if (dx >= SAVE_AT) {
        if (!isSaved(productId)) {
          const heart = ref.current?.querySelector("[aria-pressed]") ?? ref.current;
          if (heart) flyHeart(heart);
          void toggle(productId);
          navigator.vibrate?.(12);
        } else toast(`“${title}” is already in your saved items`);
      }
    }
    setDragging(false);
    reset();
    // keep g briefly so the click that follows a swipe can be cancelled
    window.setTimeout(() => (gesture.current = null), 50);
  }

  return (
    <article
      ref={ref}
      data-dragging={dragging}
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        gesture.current = null;
        setDragging(false);
        reset();
      }}
      onPointerLeave={(e) => e.pointerType === "mouse" && reset()}
      onClickCapture={(e) => {
        if (gesture.current?.swiped) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className={cn("cc-card touch-pan-y", className)}
    >
      <span aria-hidden="true" className="cc-card-shine" />
      <span aria-hidden="true" className="cc-swipe-hint">
        <span className="flex items-center gap-1.5 rounded-full bg-card/95 px-3 py-1.5 text-xs font-semibold text-destructive shadow-raised">
          <Heart className="size-3.5 fill-current" /> Save
        </span>
      </span>
      {children}
    </article>
  );
}
