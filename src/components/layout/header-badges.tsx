"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, MessageCircle, ShoppingCart } from "lucide-react";
import { getUnreadCountsAction } from "@/features/messaging/actions";
import { cn } from "@/lib/utils";

/** Messages + notifications icons with live unread counts. */
export function HeaderBadges({ initial, cart: initialCart = 0 }: { initial: { messages: number; notifications: number }; cart?: number }) {
  const [counts, setCounts] = useState(initial);
  const [cart, setCart] = useState(initialCart);
  // A fresh count from the server (after navigation/refresh) replaces the local one.
  const [serverCart, setServerCart] = useState(initialCart);
  if (serverCart !== initialCart) {
    setServerCart(initialCart);
    setCart(initialCart);
  }

  // "Add to cart" and cart checkout announce the new count instantly.
  useEffect(() => {
    const onCart = (e: Event) => setCart(Number((e as CustomEvent<number>).detail) || 0);
    window.addEventListener("cc:cart", onCart);
    return () => window.removeEventListener("cc:cart", onCart);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      if (document.visibilityState !== "visible") return;
      const next = await getUnreadCountsAction();
      if (!cancelled && next) setCounts(next);
    }
    const timer = setInterval(refresh, 30_000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return (
    <>
      <IconLink href="/cart" label="Cart" count={cart} unit="item" brand>
        <ShoppingCart className="size-[1.15rem]" />
      </IconLink>
      <IconLink href="/dashboard/messages" label="Messages" count={counts.messages}>
        <MessageCircle className="size-[1.15rem]" />
      </IconLink>
      <IconLink href="/dashboard/notifications" label="Notifications" count={counts.notifications}>
        <Bell className="size-[1.15rem]" />
      </IconLink>
    </>
  );
}

function IconLink({ href, label, count, children, unit, brand }: { href: string; label: string; count: number; children: React.ReactNode; unit?: string; brand?: boolean }) {
  return (
    <Link
      href={href}
      aria-label={count ? `${label} (${count} ${unit ? `${unit}${count === 1 ? "" : "s"}` : "unread"})` : label}
      className="relative flex size-10 items-center justify-center rounded-lg text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
    >
      {children}
      {count > 0 && (
        <span
          key={count}
          className={cn(
            "cc-badge-pop absolute top-1 right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[0.625rem] font-bold text-white tabular",
            brand ? "bg-primary" : "cc-ping bg-destructive"
          )}
        >
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}
