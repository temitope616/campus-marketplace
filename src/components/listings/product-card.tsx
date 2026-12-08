import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import type { ListingCard } from "@/features/listings/queries";
import { conditionLabels } from "@/lib/listing-constants";
import { formatNaira } from "@/lib/money";
import { TimeAgo } from "@/components/shared/time-ago";
import { VerifiedBadge } from "@/components/shared/verified-badge";
import { CardShell } from "./card-shell";
import { FavouriteButton } from "./favourite-button";
import { ListingImage } from "./listing-image";

export function ProductCard({ listing, priority, priceDrop }: { listing: ListingCard; priority?: boolean; priceDrop?: number }) {
  return (
    <CardShell
      productId={listing.id}
      title={listing.title}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card hover:border-primary/25 hover:shadow-raised"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-muted">
        <ListingImage
          publicId={listing.image}
          alt={listing.title}
          priority={priority}
          sizes="(min-width: 1280px) 290px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          className="transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.06]"
        />
        {/* Soft shade so badges stay readable on bright photos. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/10 opacity-70 transition-opacity duration-300 group-hover:opacity-100" />
        <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
          {listing.featured && (
            <span className="rounded-full bg-sponsored-tint/95 px-2 py-0.5 text-[0.6875rem] font-semibold text-sponsored shadow-card backdrop-blur">Sponsored</span>
          )}
          {priceDrop && priceDrop > 0 ? (
            <span className="rounded-full bg-primary px-2 py-0.5 text-[0.6875rem] font-semibold text-primary-foreground shadow-card">
              ↓ {formatNaira(priceDrop)}
            </span>
          ) : null}
        </div>
        <span className="absolute bottom-2 left-2 rounded-full bg-black/45 px-2 py-0.5 text-[0.6875rem] font-medium text-white backdrop-blur-md">
          {conditionLabels[listing.condition]}
        </span>
        <span
          aria-hidden="true"
          className="absolute right-2 bottom-2 hidden size-8 translate-y-2 items-center justify-center rounded-full bg-card text-foreground opacity-0 shadow-raised transition-[transform,opacity] duration-300 group-hover:translate-y-0 group-hover:opacity-100 sm:flex"
        >
          <ArrowUpRight className="size-4" />
        </span>
        <FavouriteButton productId={listing.id} title={listing.title} className="absolute top-2 right-2 z-10" />
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-3.5">
        <p className="flex items-baseline gap-1.5">
          <span className="tabular font-heading text-[1.0625rem] font-semibold tracking-tight sm:text-lg">{formatNaira(listing.price)}</span>
          {listing.isNegotiable && <span className="rounded-full bg-brand-tint px-1.5 py-px text-[0.625rem] font-semibold text-primary">Negotiable</span>}
        </p>
        <h3 className="line-clamp-2 font-sans text-sm leading-snug font-medium tracking-normal">
          <Link href={`/listings/${listing.id}`} className="outline-none after:absolute after:inset-0 focus-visible:underline">
            {listing.title}
          </Link>
        </h3>
        {listing.locationName && (
          <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{listing.locationName}</span>
          </p>
        )}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate font-medium text-foreground/80">{listing.seller.name.split(" ")[0]}</span>
            {listing.seller.verified && <VerifiedBadge />}
          </span>
          {listing.publishedAt && <TimeAgo date={listing.publishedAt} className="shrink-0" />}
        </div>
      </div>
    </CardShell>
  );
}
