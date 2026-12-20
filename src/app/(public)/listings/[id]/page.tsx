import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Bike, CalendarDays, ChevronRight, Clock, MapPin, Pencil, ShieldCheck, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Container } from "@/components/shared/container";
import { TimeAgo } from "@/components/shared/time-ago";
import { UserAvatar } from "@/components/shared/user-avatar";
import { VerifiedBadge } from "@/components/shared/verified-badge";
import { ContactSeller, ViewCounter } from "@/components/listings/contact-seller";
import { FavouriteButton } from "@/components/listings/favourite-button";
import { ImageGallery } from "@/components/listings/image-gallery";
import { ListingGrid } from "@/components/listings/listing-grid";
import { RecentlyViewedRail, TrackRecentlyViewed } from "@/components/listings/recently-viewed";
import { ReportDialog } from "@/components/listings/report-dialog";
import { ShareButton } from "@/components/listings/share-button";
import { getOwnListingStatus, getPublicListing, getRelatedListings, type ListingDetail } from "@/features/listings/queries";
import { getConversationIdForListing } from "@/features/messaging/queries";
import { getPlatformSettings } from "@/features/settings/queries";
import { formatDate } from "@/lib/format";
import { conditionHints, conditionLabels, listingStatusLabels } from "@/lib/listing-constants";
import { formatNaira } from "@/lib/money";
import { getCurrentUser } from "@/lib/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: PageProps<"/listings/[id]">): Promise<Metadata> {
  const { id } = await params;
  const listing = UUID.test(id) ? await getPublicListing(id) : null;
  if (!listing) return { title: "Listing not found" };
  return {
    title: `${listing.title} — ${formatNaira(listing.price)}`,
    description: listing.description.slice(0, 160),
  };
}

export default function ListingPage({ params }: PageProps<"/listings/[id]">) {
  return (
    <Container className="py-5 sm:py-8">
      <Suspense fallback={<ListingSkeleton />}>
        <ListingContent params={params} />
      </Suspense>
    </Container>
  );
}

function ListingSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Skeleton className="aspect-[4/3] w-full rounded-xl" />
      <div className="space-y-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    </div>
  );
}

async function ListingContent({ params }: { params: PageProps<"/listings/[id]">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const [listing, viewer] = await Promise.all([getPublicListing(id), getCurrentUser()]);

  if (!listing) {
    // The seller can still see the status of their own listing while it's in review, paused, etc.
    const own = viewer ? await getOwnListingStatus(viewer.id, id) : null;
    if (!own) notFound();
    return <OwnerNotice id={id} status={own.status} reason={own.rejectionReason} />;
  }

  const isOwner = viewer?.id === listing.seller.id;
  const sold = listing.status === "sold" || listing.quantity < 1;
  const [related, conversationId, settings] = await Promise.all([
    getRelatedListings(listing.id, listing.categoryId),
    viewer && !isOwner ? getConversationIdForListing(viewer.id, listing.id) : Promise.resolve(null),
    getPlatformSettings(),
  ]);

  return (
    <>
      {!isOwner && !sold && <ViewCounter productId={listing.id} />}
      <TrackRecentlyViewed item={{ id: listing.id, title: listing.title, price: listing.price, image: listing.image }} />

      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1 text-sm text-muted-foreground">
        <Link href="/marketplace" className="hover:text-foreground">
          Marketplace
        </Link>
        <ChevronRight className="size-3.5" aria-hidden="true" />
        <Link href={`/marketplace?category=${listing.categorySlug}`} className="truncate hover:text-foreground">
          {listing.categoryName}
        </Link>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-10">
        <div className="min-w-0 space-y-8">
          <ImageGallery images={listing.images} title={listing.title} sold={sold} />
          <section className="hidden lg:block">
            <Description listing={listing} />
          </section>
        </div>

        <div className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-xl border border-border bg-card p-5 shadow-card sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="tabular text-[1.75rem] leading-none font-semibold tracking-tight">{formatNaira(listing.price)}</p>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {listing.isNegotiable ? "Price is negotiable" : "Fixed price"}
                  {!sold && <> · {listing.quantity === 1 ? "1 available" : `${listing.quantity} available`}{listing.quantity > 1 && " (price per piece)"}</>}
                </p>
              </div>
              {listing.featured && (
                <span className="rounded-md bg-sponsored-tint px-2 py-1 text-xs font-semibold text-sponsored">Sponsored</span>
              )}
            </div>

            <h1 className="mt-4 text-xl leading-snug font-semibold sm:text-2xl">{listing.title}</h1>

            <ul className="mt-4 flex flex-wrap gap-2 text-xs">
              <li className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 font-medium" title={conditionHints[listing.condition]}>
                <Tag className="size-3.5" aria-hidden="true" /> {conditionLabels[listing.condition]}
              </li>
              {listing.locationName && (
                <li className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 font-medium">
                  <MapPin className="size-3.5" aria-hidden="true" /> {listing.locationName}
                </li>
              )}
              {listing.publishedAt && (
                <li className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 font-medium">
                  <Clock className="size-3.5" aria-hidden="true" /> <TimeAgo date={listing.publishedAt} />
                </li>
              )}
                <li className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-2.5 py-1 font-medium text-accent-foreground">
                  <Bike className="size-3.5" aria-hidden="true" /> Meetup or Chowdeck delivery — you choose
                </li>
            </ul>

            <div className="mt-5">
              {isOwner ? (
                <div className="space-y-2">
                  <p className="rounded-lg bg-brand-tint px-3 py-2.5 text-sm text-accent-foreground">This is your listing.</p>
                  <Button asChild className="h-12 w-full">
                    <Link href={`/dashboard/listings/${listing.id}/edit`}>
                      <Pencil data-icon="inline-start" /> Edit listing
                    </Link>
                  </Button>
                </div>
              ) : sold ? (
                <p className="rounded-lg bg-muted px-3 py-3 text-center text-sm font-medium">This item has been sold.</p>
              ) : (
                <ContactSeller
                  productId={listing.id}
                  title={listing.title}
                  whatsapp={listing.seller.whatsapp}
                  conversationId={conversationId}
                  loggedIn={Boolean(viewer)}
                  negotiable={listing.isNegotiable}
                  securePay={settings.marketplacePaymentsEnabled}
                  price={listing.price}
                  available={listing.quantity}
                />
              )}
            </div>

            <div className="mt-3 flex gap-2">
              {!isOwner && <FavouriteButton productId={listing.id} title={listing.title} variant="outline" className="flex-1" />}
              <ShareButton title={listing.title} price={formatNaira(listing.price)} path={`/listings/${listing.id}`} />
            </div>
          </div>

          <SellerCard listing={listing} />

          <div className="rounded-xl border border-border bg-card p-5">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="size-4 text-primary" aria-hidden="true" /> Stay safe
            </p>
            <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
              <li>• Meet in a busy, public place on campus.</li>
              <li>• Pay through CampusCycle — the seller is paid only after you confirm.</li>
              <li>• Never send money outside the app to someone you haven&apos;t met.</li>
            </ul>
            <Link href="/safety" className="mt-2 inline-block text-sm font-medium text-primary hover:underline">
              More safety tips
            </Link>
          </div>

          {!isOwner && (
            <div className="px-1">
              <ReportDialog productId={listing.id} />
            </div>
          )}
        </div>

        <section className="lg:hidden">
          <Description listing={listing} />
        </section>
      </div>

      {related.length > 0 && (
        <section className="mt-14">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-xl font-semibold">More in {listing.categoryName}</h2>
            <Link href={`/marketplace?category=${listing.categorySlug}`} className="text-sm font-medium text-primary hover:underline">
              See all
            </Link>
          </div>
          <ListingGrid listings={related} priorityCount={0} />
        </section>
      )}

      <div className="mt-14">
        <RecentlyViewedRail excludeId={listing.id} />
      </div>
    </>
  );
}

function Description({ listing }: { listing: ListingDetail }) {
  return (
    <>
      <h2 className="text-lg font-semibold">Description</h2>
      {/* Plain text only: React escapes it, line breaks are kept. */}
      <p className="mt-3 text-[0.9375rem] leading-relaxed whitespace-pre-line text-foreground/90">{listing.description}</p>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl bg-muted/60 p-4 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">Condition</dt>
          <dd className="font-medium">{conditionLabels[listing.condition]}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Category</dt>
          <dd className="font-medium">{listing.categoryName}</dd>
        </div>
        {listing.locationName && (
          <div>
            <dt className="text-muted-foreground">Location</dt>
            <dd className="font-medium">{listing.locationName}</dd>
          </div>
        )}
      </dl>
    </>
  );
}

function SellerCard({ listing }: { listing: ListingDetail }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-5">
      <UserAvatar name={listing.seller.name} image={listing.seller.image} className="size-12" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate font-semibold">
          {listing.seller.name}
          {listing.seller.verified && <VerifiedBadge />}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          {listing.seller.verified ? <span className="font-medium text-primary">Verified LASU student</span> : <span>Not yet verified</span>}
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="size-3" aria-hidden="true" /> Joined {formatDate(listing.seller.memberSince)}
          </span>
          <span>{listing.seller.activeListings} active {listing.seller.activeListings === 1 ? "listing" : "listings"}</span>
        </p>
      </div>
    </div>
  );
}

function OwnerNotice({ id, status, reason }: { id: string; status: keyof typeof listingStatusLabels; reason: string | null }) {
  const copy: Partial<Record<typeof status, string>> = {
    pending: "Your listing is being reviewed. It usually goes live within a few hours, and we'll notify you.",
    draft: "This is a draft. Finish it and submit it for review when you're ready.",
    paused: "This listing is paused, so buyers can't see it. Resume it from your dashboard.",
    rejected: reason ? `This listing wasn't approved: ${reason}` : "This listing wasn't approved. Edit it and resubmit.",
    removed: "This listing was removed by our team for breaking the listing rules.",
  };
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{listingStatusLabels[status]}</span>
      <h1 className="mt-4 text-2xl font-semibold">Only you can see this</h1>
      <p className="mt-3 text-muted-foreground">{copy[status] ?? "This listing isn't public right now."}</p>
      <div className="mt-6 flex justify-center gap-2">
        <Button asChild variant="outline">
          <Link href="/dashboard/listings">My listings</Link>
        </Button>
        {status !== "removed" && (
          <Button asChild>
            <Link href={`/dashboard/listings/${id}/edit`}>Edit listing</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
