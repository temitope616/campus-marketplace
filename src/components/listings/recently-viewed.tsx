"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { History, X } from "lucide-react";
import { formatNaira } from "@/lib/money";
import { ListingImage } from "./listing-image";

/**
 * "Recently viewed" lives only in this browser (localStorage) — no account needed,
 * nothing sent to the server. Helps students jump back to items they were considering.
 */
const KEY = "cc:recently-viewed";
const MAX = 12;

export type ViewedItem = { id: string; title: string; price: number; image: string | null; at: number };

function read(): ViewedItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    const items = raw ? (JSON.parse(raw) as ViewedItem[]) : [];
    return Array.isArray(items) ? items.filter((i) => i && typeof i.id === "string") : [];
  } catch {
    return [];
  }
}

/** Invisible: records the listing being viewed. */
export function TrackRecentlyViewed({ item }: { item: Omit<ViewedItem, "at"> }) {
  useEffect(() => {
    try {
      const next = [{ ...item, at: Date.now() }, ...read().filter((i) => i.id !== item.id)].slice(0, MAX);
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage blocked (private mode) — feature simply stays off.
    }
  }, [item]);
  return null;
}

/** Horizontal rail of recently viewed listings. Renders nothing when empty. */
export function RecentlyViewedRail({ excludeId, title = "Recently viewed" }: { excludeId?: string; title?: string }) {
  const [items, setItems] = useState<ViewedItem[]>([]);

  useEffect(() => {
    // Read after mount: localStorage only exists in the browser.
    const stored = read().filter((i) => i.id !== excludeId);
    queueMicrotask(() => setItems(stored));
  }, [excludeId]);

  if (items.length === 0) return null;

  function clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    setItems([]);
  }

  return (
    <section aria-label={title}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-sans text-base font-semibold tracking-normal">
          <History className="size-4 text-muted-foreground" aria-hidden="true" />
          {title}
        </h2>
        <button type="button" onClick={clear} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          <X className="size-3.5" /> Clear
        </button>
      </div>
      <ul className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {items.map((item) => (
          <li key={item.id} className="w-36 shrink-0 snap-start sm:w-40">
            <Link href={`/listings/${item.id}`} className="group block">
              <div className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted">
                <ListingImage publicId={item.image} alt={item.title} sizes="160px" className="transition-transform group-hover:scale-[1.03]" />
              </div>
              <p className="mt-1.5 tabular text-sm font-semibold">{formatNaira(item.price)}</p>
              <p className="truncate text-xs text-muted-foreground">{item.title}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
