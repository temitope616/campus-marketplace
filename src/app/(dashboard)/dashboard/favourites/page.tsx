import type { Metadata } from "next";
import Link from "next/link";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ProductCard } from "@/components/listings/product-card";
import { getUserFavourites } from "@/features/listings/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Favourites" };

export default async function FavouritesPage() {
  const user = await requireUser("/dashboard/favourites");
  const items = await getUserFavourites(user.id);
  const available = items.filter((i) => i.status === "active");
  const unavailable = items.filter((i) => i.status !== "active");
  const drops = available.filter((i) => i.priceAtSave && i.price < i.priceAtSave).length;

  return (
    <>
      <PageHeader
        title="Favourites"
        description={
          drops > 0
            ? `${drops} saved item${drops === 1 ? " has" : "s have"} dropped in price since you saved ${drops === 1 ? "it" : "them"}.`
            : "Items you've saved. We'll show you when the price drops."
        }
      />

      {items.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No saved items yet"
          description="Tap the heart on any listing to save it here and keep an eye on its price."
          action={
            <Button asChild>
              <Link href="/marketplace">Browse the marketplace</Link>
            </Button>
          }
        />
      ) : (
        <>
          {available.length > 0 && (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {available.map((item) => (
                <li key={item.id}>
                  <ProductCard listing={item} priceDrop={item.priceAtSave ? item.priceAtSave - item.price : undefined} />
                </li>
              ))}
            </ul>
          )}
          {unavailable.length > 0 && (
            <section className="mt-10">
              <h2 className="mb-3 font-sans text-base font-semibold tracking-normal text-muted-foreground">No longer available</h2>
              <ul className="grid grid-cols-2 gap-3 opacity-60 sm:grid-cols-3 sm:gap-4">
                {unavailable.map((item) => (
                  <li key={item.id}>
                    <ProductCard listing={item} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
