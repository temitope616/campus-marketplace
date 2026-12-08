"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, MessageCircle } from "lucide-react";
import { getUnreadCountsAction } from "@/features/messaging/actions";
import { cn } from "@/lib/utils";

/** Messages + notifications icons with live unread counts. */
export function HeaderBadges({ initial }: { initial: { messages: number; notifications: number } }) {
  const [counts, setCounts] = useState(initial);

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
      <IconLink href="/dashboard/messages" label="Messages" count={counts.messages}>
        <MessageCircle className="size-[1.15rem]" />
      </IconLink>
      <IconLink href="/dashboard/notifications" label="Notifications" count={counts.notifications}>
        <Bell className="size-[1.15rem]" />
      </IconLink>
    </>
  );
}

function IconLink({ href, label, count, children }: { href: string; label: string; count: number; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-label={count ? `${label} (${count} unread)` : label}
      className="relative flex size-10 items-center justify-center rounded-lg text-foreground/80 transition-colors hover:bg-muted hover:text-foreground"
    >
      {children}
      {count > 0 && (
        <span
          key={count}
          className={cn("cc-badge-pop cc-ping absolute top-1 right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-destructive px-1 text-[0.625rem] font-bold text-white tabular")}
        >
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}
