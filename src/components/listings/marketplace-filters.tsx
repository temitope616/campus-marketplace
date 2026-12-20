"use client";

import { useState } from "react";
import Form from "next/form";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { CategoryOption, ListingFilters } from "@/features/listings/queries";
import { conditionLabels, conditions } from "@/lib/listing-constants";
import { cn } from "@/lib/utils";

/**
 * Filter form. A plain GET form to /marketplace, so filters live in the URL
 * (shareable, back-button friendly) and work even before JavaScript loads.
 */
function FilterForm({ filters, categories, onSubmitted }: { filters: ListingFilters; categories: CategoryOption[]; onSubmitted?: () => void }) {
  const [selected, setSelected] = useState<string[]>(filters.conditions ?? []);

  return (
    <Form action="/marketplace" onSubmit={onSubmitted} className="space-y-6">
      {filters.q && <input type="hidden" name="q" value={filters.q} />}
      {filters.sort && filters.sort !== "newest" && <input type="hidden" name="sort" value={filters.sort} />}
      {selected.length > 0 && <input type="hidden" name="condition" value={selected.join(",")} />}

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Category</legend>
        <div className="max-h-72 space-y-0.5 overflow-y-auto pr-1">
          <label className="flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm hover:bg-muted">
            <input type="radio" name="category" value="" defaultChecked={!filters.category} className="accent-[var(--primary)]" />
            All categories
          </label>
          {categories.map((c) => (
            <label key={c.id} className="flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm hover:bg-muted">
              <input type="radio" name="category" value={c.slug} defaultChecked={filters.category === c.slug} className="accent-[var(--primary)]" />
              <span className="flex-1">{c.name}</span>
              {c.activeCount > 0 && <span className="text-xs text-muted-foreground tabular">{c.activeCount}</span>}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Condition</legend>
        <div className="flex flex-wrap gap-2">
          {conditions.map((c) => {
            const on = selected.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => setSelected((prev) => (on ? prev.filter((x) => x !== c) : [...prev, c]))}
                className={cn(
                  "h-9 rounded-full border px-3.5 text-sm font-medium transition-colors",
                  on ? "border-primary bg-brand-tint text-accent-foreground" : "border-border hover:bg-muted"
                )}
              >
                {conditionLabels[c]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Price (₦)</legend>
        <div className="flex items-center gap-2">
          <input
            name="min"
            inputMode="numeric"
            placeholder="Min"
            aria-label="Minimum price"
            defaultValue={filters.min ?? ""}
            className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
          />
          <span className="text-muted-foreground">–</span>
          <input
            name="max"
            inputMode="numeric"
            placeholder="Max"
            aria-label="Maximum price"
            defaultValue={filters.max ?? ""}
            className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/15"
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[
            { label: "Under ₦10k", max: 10000 },
            { label: "Under ₦50k", max: 50000 },
            { label: "Under ₦150k", max: 150000 },
          ].map((p) => (
            <button
              key={p.label}
              type="submit"
              name="max"
              value={p.max}
              className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              {p.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex gap-2">
        <Button type="submit" className="flex-1">
          Show results
        </Button>
        <Button asChild variant="ghost">
          <Link href={filters.q ? `/marketplace?q=${encodeURIComponent(filters.q)}` : "/marketplace"} onClick={onSubmitted}>
            Reset
          </Link>
        </Button>
      </div>
    </Form>
  );
}

type Props = { filters: ListingFilters; categories: CategoryOption[] };

/** Sidebar on large screens. */
export function DesktopFilters({ filters, categories }: Props) {
  return (
    // Laptop/desktop only: the filter panel stays pinned under the header while the listings scroll.
    // If the panel is taller than the screen, it scrolls on its own instead of moving with the page.
    <aside className="hidden lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain">
      <div className="rounded-xl border border-border bg-card p-5 shadow-card">
        <FilterForm filters={filters} categories={categories} />
      </div>
    </aside>
  );
}

/** "Filters" button that opens a bottom sheet on phones and tablets. */
export function MobileFilters({ filters, categories }: Props) {
  const [open, setOpen] = useState(false);
  const activeCount =
    (filters.category ? 1 : 0) + (filters.conditions?.length ? 1 : 0) + (filters.min || filters.max ? 1 : 0);

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="outline" className="lg:hidden">
            <SlidersHorizontal data-icon="inline-start" />
            Filters
            {activeCount > 0 && (
              <span className="ml-0.5 flex size-5 items-center justify-center rounded-full bg-primary text-[0.6875rem] text-primary-foreground">
                {activeCount}
              </span>
            )}
          </Button>
        </SheetTrigger>
        <SheetContent side="bottom" className="max-h-[88svh] overflow-y-auto rounded-t-2xl px-5 pb-8">
          <SheetHeader className="px-0">
            <SheetTitle>Filters</SheetTitle>
            <SheetDescription className="sr-only">Narrow down the listings</SheetDescription>
          </SheetHeader>
          <FilterForm filters={filters} categories={categories} onSubmitted={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}
