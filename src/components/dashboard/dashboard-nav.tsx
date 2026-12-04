"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, LayoutDashboard, Plus, Settings, Store, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";

// Messages and notifications are added in the next phase.
const items = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/listings", label: "My listings", icon: Store },
  { href: "/sell", label: "Sell an item", icon: Plus },
  { href: "/dashboard/favourites", label: "Favourites", icon: Heart },
  { href: "/dashboard/profile", label: "Profile", icon: UserRound },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export function DashboardNav() {
  return <DashboardNavLinks pathname={usePathname()} />;
}

/** Also used as the Suspense fallback (no active item) while the URL is resolved. */
export function DashboardNavLinks({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Dashboard" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:flex-col md:px-0">
      {items.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 shrink-0 items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors",
              active ? "bg-brand-tint text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
