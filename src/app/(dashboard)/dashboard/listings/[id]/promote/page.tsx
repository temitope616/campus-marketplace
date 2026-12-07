import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import { getActivePackages, getPromoteContext } from "@/features/featured/queries";
import { formatDate } from "@/lib/format";
import { requireVerifiedStudent } from "@/lib/session";
import { PromoteForm } from "./promote-form";

export const metadata: Metadata = { title: "Feature your listing" };

export default async function PromotePage({ params }: PageProps<"/dashboard/listings/[id]/promote">) {
  const { id } = await params;
  const user = await requireVerifiedStudent(`/dashboard/listings/${id}/promote`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [ctx, packages] = await Promise.all([getPromoteContext(user.id, id), getActivePackages()]);
  if (!ctx) notFound();
  const { listing, balanceKobo } = ctx;
  const runningUntil = listing.featuredUntil && listing.featuredUntil > new Date() ? listing.featuredUntil : null;

  if (listing.status !== "active") {
    return (
      <>
        <PageHeader title="Feature your listing" description="Only live listings can be featured." />
        <Button asChild variant="outline">
          <Link href="/dashboard/listings">Back to my listings</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Feature your listing"
        description={`Put “${listing.title}” at the top of search results and on the homepage, marked as Sponsored.`}
      />
      <div className="max-w-2xl space-y-5">
        {runningUntil && (
          <p className="rounded-lg bg-sponsored-tint px-3.5 py-3 text-sm text-sponsored">
            Featured until {formatDate(runningUntil)}. Buying another boost adds the days on top.
          </p>
        )}
        {packages.length === 0 ? (
          <p className="text-sm text-muted-foreground">Featured listings aren&apos;t available right now.</p>
        ) : (
          <PromoteForm productId={listing.id} packages={packages} balanceKobo={balanceKobo} />
        )}
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          <li>• Paid from your CampusCycle wallet — this is optional, and only sellers who choose it pay.</li>
          <li>• Featuring gives more visibility; it doesn&apos;t guarantee a sale.</li>
          <li>• If the listing sells or you pause it, the remaining days aren&apos;t refunded.</li>
        </ul>
      </div>
    </>
  );
}
