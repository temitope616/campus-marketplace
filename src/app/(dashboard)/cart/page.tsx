import type { Metadata } from "next";
import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { wallets } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { getCart } from "@/features/cart/queries";
import { readSettings } from "@/features/settings/queries";
import { hasPin } from "@/lib/pin";
import { requireUser } from "@/lib/session";
import { CartView } from "./cart-view";

export const metadata: Metadata = { title: "Cart" };

export default async function CartPage() {
  const user = await requireUser("/cart");
  const [items, settings, [wallet], pinSet] = await Promise.all([
    getCart(user.id),
    readSettings(),
    db.select({ balance: wallets.balanceKobo }).from(wallets).where(eq(wallets.userId, user.id)),
    hasPin(user.id),
  ]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Your cart" description="Pick several items and pay for them all at once from your wallet." />
      {items.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Your cart is empty"
          description="Tap “Add to cart” on any listing to collect items, then pay for them together."
          action={
            <Button asChild>
              <Link href="/marketplace">Browse items</Link>
            </Button>
          }
        />
      ) : (
        <CartView
          items={items}
          hasPin={pinSet}
          paymentsOn={settings.marketplacePaymentsEnabled}
          balanceKobo={wallet?.balance ?? 0}
          savedAddress={user.profile.address ?? ""}
          savedArea={user.profile.deliveryArea ?? ""}
          savedCoords={user.profile.addressLat != null && user.profile.addressLng != null ? { lat: user.profile.addressLat, lng: user.profile.addressLng } : null}
          savedPhone={user.profile.whatsappNumber ?? user.profile.phone ?? ""}
          fees={{
            commissionType: settings.commissionType,
            commissionRate: settings.commissionRate,
            commissionFixedKobo: settings.commissionFixedKobo,
            deliveryEarningType: settings.deliveryEarningType,
            deliveryEarningRate: settings.deliveryEarningRate,
            deliveryEarningFixedKobo: settings.deliveryEarningFixedKobo,
          }}
        />
      )}
    </div>
  );
}
