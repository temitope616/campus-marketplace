"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { sortOptions } from "@/lib/listing-constants";

export function SortSelect({ value }: { value: string }) {
  const router = useRouter();
  const params = useSearchParams();

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="hidden text-muted-foreground sm:inline">Sort</span>
      <select
        value={value}
        onChange={(event) => {
          const next = new URLSearchParams(params.toString());
          if (event.target.value === "newest") next.delete("sort");
          else next.set("sort", event.target.value);
          next.delete("page");
          router.push(`/marketplace${next.size ? `?${next}` : ""}`);
        }}
        className="h-10 rounded-lg border border-input bg-card px-3 text-sm font-medium outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
        aria-label="Sort listings"
      >
        {sortOptions.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
