import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { LayoutGrid, SearchX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/shared/container";
import { EmptyState } from "@/components/shared/empty-state";
import { ListingGrid, ListingGridSkeleton } from "@/components/listings/listing-grid";
import { DesktopFilters, MobileFilters } from "@/components/listings/marketplace-filters";
import { Pagination } from "@/components/listings/pagination";
import { RecentlyViewedRail } from "@/components/listings/recently-viewed";
import { SortSelect } from "@/components/listings/sort-select";
import { getCategoriesWithCounts, parseFilters, searchListings, type ListingFilters } from "@/features/listings/queries";
import { pluralize } from "@/lib/format";
import { conditionLabels } from "@/lib/listing-constants";
import { formatNaira } from "@/lib/money";
import { getCategoryIcon } from "@/lib/category-icons";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Marketplace",
  description: "Browse laptops, phones, textbooks, hostel appliances and more from LASU Ojo campus students.",
};

export default function MarketplacePage({ searchParams }: PageProps<"/marketplace">) {
  return (
    <Container className="py-6 sm:py-8">
      <Suspense fallback={<MarketplaceSkeleton />}>
        <MarketplaceResults searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}

function MarketplaceSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
      <div className="hidden h-96 rounded-xl bg-muted lg:block" />
      <div>
        <div className="mb-6 h-8 w-48 rounded bg-muted" />
        <ListingGridSkeleton count={12} />
      </div>
    </div>
  );
}

async function MarketplaceResults({ searchParams }: { searchParams: PageProps<"/marketplace">["searchParams"] }) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const [result, categories] = await Promise.all([searchListings(filters), getCategoriesWithCounts()]);
  const category = categories.find((c) => c.slug === filters.category);

  const heading = filters.q ? `Results for “${filters.q}”` : category ? category.name : "All listings";
  const urlParams = {
    q: filters.q,
    category: filters.category,
    condition: filters.conditions?.join(","),
    min: filters.min?.toString(),
    max: filters.max?.toString(),
    sort: filters.sort === "newest" ? undefined : filters.sort,
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
      <DesktopFilters filters={filters} categories={categories} />

      <div className="min-w-0">
        {/* Phones & tablets: swipeable category chips (desktop has the sidebar). */}
        <nav aria-label="Categories" className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:hidden">
          {[{ slug: "", name: "All", icon: "layout-grid" }, ...categories].map((c, i) => {
            const active = (filters.category ?? "") === c.slug;
            const Icon = c.slug ? getCategoryIcon(c.icon) : LayoutGrid;
            const sp = new URLSearchParams();
            if (filters.q) sp.set("q", filters.q);
            if (c.slug) sp.set("category", c.slug);
            return (
              <Link
                key={c.slug || "all"}
                href={sp.size ? `/marketplace?${sp}` : "/marketplace"}
                aria-current={active ? "page" : undefined}
                style={{ "--i": i } as React.CSSProperties}
                className={cn(
                  "cc-stagger cc-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[0.8125rem] font-medium transition-colors",
                  active ? "border-primary bg-primary text-primary-foreground shadow-float" : "border-border bg-card text-muted-foreground"
                )}
              >
                <Icon aria-hidden="true" className="size-3.5" />
                {c.name}
              </Link>
            );
          })}
        </nav>

        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold">{heading}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{pluralize(result.total, "item")} available</p>
          </div>
          <div className="flex items-center gap-2">
            <MobileFilters filters={filters} categories={categories} />
            <SortSelect value={filters.sort ?? "newest"} />
          </div>
        </div>

        <ActiveFilters filters={filters} categoryName={category?.name} />

        {result.items.length > 0 ? (
          <>
            <ListingGrid listings={result.items} />
            <div className="mt-10">
              <Pagination page={result.page} pageCount={result.pageCount} basePath="/marketplace" params={urlParams} />
            </div>
          </>
        ) : (
          <EmptyState
            icon={SearchX}
            title={filters.q || filters.category || filters.min || filters.max || filters.conditions ? "No matching listings" : "No listings yet"}
            description={
              filters.q
                ? "Try a shorter or different search term, or remove some filters. New items are added every day."
                : "Nothing here right now. Check back soon, or be the first to list something."
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild variant="outline">
                  <Link href="/marketplace">Clear filters</Link>
                </Button>
                <Button asChild>
                  <Link href="/sell">Sell an item</Link>
                </Button>
              </div>
            }
          />
        )}

        <div className="mt-12">
          <RecentlyViewedRail />
        </div>
      </div>
    </div>
  );
}

function ActiveFilters({ filters, categoryName }: { filters: ListingFilters; categoryName?: string }) {
  const base = {
    q: filters.q,
    category: filters.category,
    condition: filters.conditions?.join(","),
    min: filters.min?.toString(),
    max: filters.max?.toString(),
    sort: filters.sort === "newest" ? undefined : filters.sort,
  };
  const without = (...keys: (keyof typeof base)[]) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(base)) if (v && !keys.includes(k as keyof typeof base)) sp.set(k, v);
    return sp.size ? `/marketplace?${sp}` : "/marketplace";
  };

  const chips: { label: string; href: string }[] = [];
  if (filters.q) chips.push({ label: `“${filters.q}”`, href: without("q") });
  if (categoryName) chips.push({ label: categoryName, href: without("category") });
  if (filters.conditions?.length) chips.push({ label: filters.conditions.map((c) => conditionLabels[c]).join(", "), href: without("condition") });
  if (filters.min || filters.max) {
    const label = filters.min && filters.max ? `${formatNaira(filters.min)} – ${formatNaira(filters.max)}` : filters.min ? `From ${formatNaira(filters.min)}` : `Up to ${formatNaira(filters.max!)}`;
    chips.push({ label, href: without("min", "max") });
  }
  if (chips.length === 0) return null;

  return (
    <div className="mb-5 flex flex-wrap gap-2">
      {chips.map((chip) => (
        <Link
          key={chip.label}
          href={chip.href}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card pr-2.5 pl-3 text-xs font-medium hover:bg-muted"
          aria-label={`Remove filter ${chip.label}`}
        >
          {chip.label}
          <X className="size-3.5 text-muted-foreground" />
        </Link>
      ))}
    </div>
  );
}
