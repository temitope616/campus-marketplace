import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Clock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-header";
import { ListingForm } from "@/components/listings/listing-form";
import { createListingAction } from "@/features/listings/actions";
import { getActiveLocations, getCategoriesWithCounts } from "@/features/listings/queries";
import { getPlatformSettings } from "@/features/settings/queries";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Sell an item" };

export default async function SellPage() {
  const user = await requireUser("/sell");

  if (user.profile.verificationStatus !== "verified") {
    const pending = user.profile.verificationStatus === "pending";
    return (
      <div className="mx-auto max-w-lg py-8 text-center">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-brand-tint text-primary">
          {pending ? <Clock className="size-6" /> : <BadgeCheck className="size-6" />}
        </div>
        <h1 className="mt-5 text-2xl font-semibold">{pending ? "Almost there" : "Verify you're a LASU student to sell"}</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {pending
            ? "Your student verification is being reviewed. We'll notify you as soon as you can start listing."
            : "Only verified students can sell on CampusCycle. It takes about two minutes: add your matric number and a photo of your student ID."}
        </p>
        {!user.emailVerified && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-warning-tint px-3 py-2 text-sm text-warning">
            <Mail className="size-4" /> Confirm your email first — check your inbox.
          </p>
        )}
        <div className="mt-6 flex justify-center gap-2">
          {!pending && (
            <Button asChild>
              <Link href="/dashboard/profile#verification">Verify now</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link href="/marketplace">Browse the marketplace</Link>
          </Button>
        </div>
      </div>
    );
  }

  const [categories, locations, settings] = await Promise.all([getCategoriesWithCounts(), getActiveLocations(), getPlatformSettings()]);

  return (
    <>
      <PageHeader title="Sell an item" description="Listing is free. When it sells through CampusCycle, our commission comes out of your payout — buyers pay no extra fee." />
      <ListingForm
        mode="create"
        action={createListingAction}
        categories={categories}
        locations={locations}
        maxImages={settings.maxImagesPerListing}
        approvalRequired={settings.listingApprovalRequired}
        canWhatsapp={user.profile.whatsappEnabled && Boolean(user.profile.phone)}
        defaults={{
          title: "",
          description: "",
          price: "",
          quantity: "1",
          categoryId: "",
          condition: "",
          locationId: "",
          isNegotiable: true,
          contactPreference: "in_app",
          chowdeckDelivery: false,
          images: [],
        }}
      />
    </>
  );
}
