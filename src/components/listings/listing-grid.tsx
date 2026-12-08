import { Skeleton } from "@/components/ui/skeleton";
import type { ListingCard } from "@/features/listings/queries";
import { cn } from "@/lib/utils";
import { ProductCard } from "./product-card";

const gridClass = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4";

export function ListingGrid({ listings, className, priorityCount = 4 }: { listings: ListingCard[]; className?: string; priorityCount?: number }) {
  return (
    <ul className={cn(gridClass, className)}>
      {listings.map((listing, i) => (
        <li key={listing.id} className="cc-stagger flex" style={{ "--i": i % 12 } as React.CSSProperties}>
          <div className="w-full">
            <ProductCard listing={listing} priority={i < priorityCount} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ListingGridSkeleton({ count = 8, className }: { count?: number; className?: string }) {
  return (
    <div className={cn(gridClass, className)} aria-busy="true" aria-label="Loading listings">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-border bg-card">
          <Skeleton className="aspect-[4/3] w-full rounded-none" />
          <div className="space-y-2 p-3.5">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
