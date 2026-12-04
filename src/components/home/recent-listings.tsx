import Link from "next/link";
import { ArrowRight, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Container, SectionHeading } from "@/components/shared/container";
import { EmptyState } from "@/components/shared/empty-state";
import { ListingGrid } from "@/components/listings/listing-grid";
import { RecentlyViewedRail } from "@/components/listings/recently-viewed";
import { getFeaturedListings, getRecentListings } from "@/features/listings/queries";

/** Real, recently approved listings. Never placeholder products. */
export async function RecentListings() {
  const [recent, featured] = await Promise.all([getRecentListings(8), getFeaturedListings(4)]);

  return (
    <section className="border-y border-border bg-surface-sunken/60 py-14 sm:py-16">
      <Container className="space-y-12">
        <RecentlyViewedRail title="Continue browsing" />

        {featured.length > 0 && (
          <div>
            <SectionHeading eyebrow="Sponsored" title="Featured by sellers" description="Sellers paid to promote these listings." />
            <ListingGrid listings={featured} className="mt-6" priorityCount={0} />
          </div>
        )}

        <div>
          <SectionHeading
            eyebrow="Fresh on campus"
            title="Recently listed"
            action={
              recent.length > 0 ? (
                <Button asChild variant="ghost">
                  <Link href="/marketplace">
                    View all
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
              ) : undefined
            }
          />
          {recent.length > 0 ? (
            <ListingGrid listings={recent} className="mt-6" priorityCount={0} />
          ) : (
            <EmptyState
              className="mt-8"
              icon={Store}
              title="No listings yet"
              description="New items from LASU students will appear here. Have something you no longer use? Be one of the first sellers on CampusCycle."
              action={
                <Button asChild>
                  <Link href="/sell">List an item</Link>
                </Button>
              }
            />
          )}
        </div>
      </Container>
    </section>
  );
}
