import Link from "next/link";
import { MapPin } from "lucide-react";
import type { ListingCard } from "@/features/listings/queries";
import { conditionLabels } from "@/lib/listing-constants";
import { formatNaira } from "@/lib/money";
import { TimeAgo } from "@/components/shared/time-ago";
import { VerifiedBadge } from "@/components/shared/verified-badge";
import { FavouriteButton } from "./favourite-button";
import { ListingImage } from "./listing-image";

export function ProductCard({ listing, priority, priceDrop }: { listing: ListingCard; priority?: boolean; priceDrop?: number }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-card transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-raised motion-reduce:hover:translate-y-0">
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        <ListingImage
          publicId={listing.image}
          alt={listing.title}
          priority={priority}
          sizes="(min-width: 1280px) 290px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          className="transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
          {listing.featured && (
            <span className="rounded-md bg-sponsored-tint px-1.5 py-0.5 text-[0.6875rem] font-semibold text-sponsored">Sponsored</span>
          )}
          {priceDrop && priceDrop > 0 ? (
            <span className="rounded-md bg-primary px-1.5 py-0.5 text-[0.6875rem] font-semibold text-primary-foreground">
              ↓ {formatNaira(priceDrop)}
            </span>
          ) : null}
        </div>
        <FavouriteButton productId={listing.id} title={listing.title} className="absolute top-2 right-2 z-10" />
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-3.5">
        <p className="flex items-baseline gap-1.5">
          <span className="tabular text-base font-semibold tracking-tight sm:text-[1.0625rem]">{formatNaira(listing.price)}</span>
          {listing.isNegotiable && <span className="text-[0.6875rem] font-medium text-muted-foreground">Negotiable</span>}
        </p>
        <h3 className="line-clamp-2 font-sans text-sm leading-snug font-medium tracking-normal">
          <Link href={`/listings/${listing.id}`} className="outline-none after:absolute after:inset-0 focus-visible:underline">
            {listing.title}
          </Link>
        </h3>
        <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <span className="shrink-0">{conditionLabels[listing.condition]}</span>
          {listing.locationName && (
            <>
              <span aria-hidden="true">·</span>
              <MapPin className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{listing.locationName}</span>
            </>
          )}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-xs text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate">{listing.seller.name.split(" ")[0]}</span>
            {listing.seller.verified && <VerifiedBadge />}
          </span>
          {listing.publishedAt && <TimeAgo date={listing.publishedAt} className="shrink-0" />}
        </div>
      </div>
    </article>
  );
}
