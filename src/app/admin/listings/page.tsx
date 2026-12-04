import { ClipboardCheck, Flag } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { TimeAgo } from "@/components/shared/time-ago";
import { VerifiedBadge } from "@/components/shared/verified-badge";
import { ListingImage } from "@/components/listings/listing-image";
import { getPendingListings } from "@/features/admin/queries";
import { conditionLabels } from "@/lib/listing-constants";
import { formatNaira } from "@/lib/money";
import { requireAdmin } from "@/lib/session";
import { ReviewActions } from "../review-actions";

export const metadata = { title: "Listing reviews" };

export default async function ListingReviewsPage() {
  await requireAdmin();
  const listings = await getPendingListings();

  return (
    <>
      <h1 className="text-2xl font-semibold">Listing reviews</h1>
      <p className="mt-1 text-sm text-muted-foreground">Approve listings that are genuine, allowed and clearly described.</p>

      {listings.length === 0 ? (
        <EmptyState className="mt-6" icon={ClipboardCheck} title="All caught up" description="No listings are waiting for review." />
      ) : (
        <ul className="mt-6 space-y-4">
          {listings.map((l) => (
            <li key={l.id} className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {l.images.map((img, i) => (
                  <div key={img} className="relative size-28 shrink-0 overflow-hidden rounded-lg border border-border bg-muted sm:size-32">
                    <ListingImage publicId={img} alt={`${l.title} photo ${i + 1}`} sizes="128px" />
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-semibold">{l.title}</p>
                  <p className="mt-0.5 text-sm">
                    <span className="font-semibold tabular">{formatNaira(l.price)}</span>
                    <span className="text-muted-foreground"> · {conditionLabels[l.condition]} · {l.categoryName}</span>
                  </p>
                  <p className="mt-3 line-clamp-4 text-sm whitespace-pre-line text-foreground/85">{l.description}</p>
                  <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      {l.sellerName} {l.sellerVerified && <VerifiedBadge />}
                    </span>
                    <span>{l.sellerEmail}</span>
                    <span>
                      Submitted <TimeAgo date={l.createdAt} />
                    </span>
                    {l.reportCount > 0 && (
                      <span className="inline-flex items-center gap-1 font-medium text-destructive">
                        <Flag className="size-3" /> {l.reportCount} report{l.reportCount === 1 ? "" : "s"}
                      </span>
                    )}
                  </p>
                </div>
                <ReviewActions kind="listing" id={l.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
