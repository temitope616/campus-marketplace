import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { conversations, messages, products, wallets } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-header";
import { readSettings } from "@/features/settings/queries";
import { hasPin } from "@/lib/pin";
import { requireUser } from "@/lib/session";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage({ params, searchParams }: PageProps<"/checkout/[productId]">) {
  const { productId } = await params;
  const sp = await searchParams;
  const user = await requireUser(`/checkout/${productId}`);
  if (!/^[0-9a-f-]{36}$/i.test(productId)) notFound();

  const [product] = await db
    .select({ id: products.id, title: products.title, price: products.price, status: products.status, sellerId: products.sellerId, chowdeck: products.chowdeckDelivery, stock: products.quantity })
    .from(products)
    .where(and(eq(products.id, productId), isNull(products.deletedAt)));
  if (!product) notFound();

  const settings = await readSettings();
  if (!settings.marketplacePaymentsEnabled || product.status !== "active" || product.stock < 1 || product.sellerId === user.id) {
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <h1 className="text-2xl font-semibold">Can&apos;t check out</h1>
        <p className="mt-2 text-muted-foreground">
          {product.sellerId === user.id ? "This is your own listing." : product.status !== "active" ? "This item is no longer available." : "Secure payments are currently turned off."}
        </p>
        <Button asChild className="mt-6">
          <Link href={`/listings/${product.id}`}>Back to listing</Link>
        </Button>
      </div>
    );
  }

  // An accepted offer from this buyer sets the price.
  const offerId = typeof sp.offer === "string" && /^[0-9a-f-]{36}$/i.test(sp.offer) ? sp.offer : "";
  let price = product.price;
  if (offerId) {
    const [offer] = await db
      .select({ amount: messages.offerAmount })
      .from(messages)
      .innerJoin(conversations, eq(conversations.id, messages.conversationId))
      .where(and(eq(messages.id, offerId), eq(messages.offerStatus, "accepted"), eq(messages.senderId, user.id), eq(conversations.productId, product.id)));
    if (offer?.amount) price = offer.amount;
  }

  const [wallet] = await db.select({ balance: wallets.balanceKobo }).from(wallets).where(eq(wallets.userId, user.id));
  const askedQty = Number(typeof sp.qty === "string" ? sp.qty : 1);
  const quantity = Number.isInteger(askedQty) ? Math.min(Math.max(askedQty, 1), product.stock) : 1;
  const pinSet = await hasPin(user.id);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Secure checkout" description="Your money is held safely until you confirm you received the item." />
      <CheckoutForm
        product={{ id: product.id, title: product.title, priceNaira: price, chowdeck: product.chowdeck, listPrice: product.price, stock: product.stock }}
        initialQuantity={quantity}
        hasPin={pinSet}
        offerId={offerId}
        savedAddress={user.profile.address ?? ""}
        savedArea={user.profile.deliveryArea ?? ""}
        savedCoords={user.profile.addressLat != null && user.profile.addressLng != null ? { lat: user.profile.addressLat, lng: user.profile.addressLng } : null}
        savedPhone={user.profile.whatsappNumber ?? user.profile.phone ?? ""}
        balanceKobo={wallet?.balance ?? 0}
        fees={{
          commissionType: settings.commissionType,
          commissionRate: settings.commissionRate,
          commissionFixedKobo: settings.commissionFixedKobo,
          deliveryEarningType: settings.deliveryEarningType,
          deliveryEarningRate: settings.deliveryEarningRate,
          deliveryEarningFixedKobo: settings.deliveryEarningFixedKobo,
        }}
      />
    </div>
  );
}
