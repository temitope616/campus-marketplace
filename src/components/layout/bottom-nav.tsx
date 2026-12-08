"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Home, LayoutGrid, Plus, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
  { href: "/marketplace", label: "Browse", icon: LayoutGrid, match: (p: string) => p.startsWith("/marketplace") || p.startsWith("/listings") },
  { href: "/sell", label: "Sell", icon: Plus, match: (p: string) => p.startsWith("/sell"), primary: true },
  { href: "/dashboard/favourites", label: "Saved", icon: Heart, match: (p: string) => p.startsWith("/dashboard/favourites"), fly: "saved" },
  { href: "/dashboard", label: "Account", icon: UserRound, match: (p: string) => p.startsWith("/dashboard") && !p.startsWith("/dashboard/favourites") },
];

/** Screens that already have their own bottom bar (forms, chat, checkout). */
function hiddenOn(path: string) {
  return path.startsWith("/sell") || path.startsWith("/checkout") || /\/dashboard\/listings\/[^/]+\/(edit|promote)/.test(path) || /\/dashboard\/messages\/[^/]+/.test(path);
}

/**
 * Floating bottom navigation for phones. Hides while scrolling down (more room to read),
 * reappears on scroll up. A pill slides under the active tab. md:hidden — desktop keeps the header.
 */
export function BottomNav() {
  const pathname = usePathname();
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    lastY.current = window.scrollY;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const y = window.scrollY;
        const delta = y - lastY.current;
        if (Math.abs(delta) > 8) {
          setHidden(delta > 0 && y > 120);
          lastY.current = y;
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  if (hiddenOn(pathname)) return null;
  const active = items.findIndex((i) => i.match(pathname));

  return (
    <>
      <div aria-hidden="true" className="h-24 md:hidden" />
      <nav
        aria-label="Quick navigation"
        data-hidden={hidden}
        className="cc-bottom-nav fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 md:hidden"
      >
        <ul className="relative mx-auto grid max-w-md grid-cols-5 items-center rounded-2xl border border-white/10 bg-panel/95 px-1.5 py-1.5 text-white shadow-float backdrop-blur-xl">
          {active >= 0 && !items[active].primary && (
            <span
              aria-hidden="true"
              className="cc-nav-pill absolute top-1.5 bottom-1.5 left-1.5 rounded-xl bg-white/12"
              style={{ width: "calc((100% - 0.75rem) / 5)", transform: `translateX(${active * 100}%)` }}
            />
          )}
          {items.map(({ href, label, icon: Icon, primary, fly }, i) => {
            const isActive = i === active;
            return (
              <li key={href} className="relative flex justify-center">
                <Link
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  data-fly-target={fly}
                  className={cn(
                    "cc-press flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[0.6875rem] font-medium outline-none focus-visible:ring-2 focus-visible:ring-panel-accent",
                    primary ? "-mt-7" : "w-full",
                    isActive ? "text-white" : "text-white/65"
                  )}
                >
                  {primary ? (
                    <span className="flex size-13 items-center justify-center rounded-2xl bg-gradient-to-br from-panel-accent to-primary text-panel shadow-float ring-4 ring-background">
                      <Icon className="size-6" strokeWidth={2.4} aria-hidden="true" />
                    </span>
                  ) : (
                    <Icon className={cn("size-5 transition-transform duration-300", isActive && "scale-110")} aria-hidden="true" />
                  )}
                  <span className={primary ? "mt-0.5" : ""}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

/** Static fallback while the pathname is resolved (keeps layout stable). */
export function BottomNavFallback() {
  return <div aria-hidden="true" className="h-24 md:hidden" />;
}
