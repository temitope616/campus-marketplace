"use client";

import { useEffect, useState } from "react";
import { formatDate, timeAgo } from "@/lib/format";

/**
 * "3 hours ago". The server renders the plain date (so cached pages stay
 * correct), then the browser swaps in the relative time.
 */
export function TimeAgo({ date, className }: { date: Date | string; className?: string }) {
  const iso = typeof date === "string" ? date : date.toISOString();
  const [label, setLabel] = useState(() => formatDate(iso));

  useEffect(() => {
    const update = () => setLabel(timeAgo(iso));
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, [iso]);

  return (
    <time dateTime={iso} title={formatDate(iso)} className={className}>
      {label}
    </time>
  );
}
