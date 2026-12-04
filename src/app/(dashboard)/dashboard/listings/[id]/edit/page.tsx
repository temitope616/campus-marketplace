import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/dashboard/page-header";
import { ListingForm } from "@/components/listings/listing-form";
import { updateListingAction } from "@/features/listings/actions";
import { getActiveLocations, getCategoriesWithCounts, getEditableListing } from "@/features/listings/queries";
import { getPlatformSettings } from "@/features/settings/queries";
import { requireVerifiedStudent } from "@/lib/session";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditListingPage({ params }: PageProps<"/dashboard/listings/[id]/edit">) {
  const { id } = await params;
  const user = await requireVerifiedStudent(`/dashboard/listings/${id}/edit`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [listing, categories, locations, settings] = await Promise.all([
    getEditableListing(user.id, id),
    getCategoriesWithCounts(),
    getActiveLocations(),
    getPlatformSettings(),
  ]);
  if (!listing) notFound();
  if (listing.status === "sold") {
    return <PageHeader title="This item is sold" description="Sold listings can't be edited. List a new item instead." />;
  }

  const live = ["active", "paused", "pending"].includes(listing.status);

  return (
    <>
      <PageHeader
        title="Edit listing"
        description={listing.status === "rejected" ? "Fix what our team mentioned, then resubmit." : "Update the details and save."}
      />
      <ListingForm
        mode={live ? "edit-live" : "edit-draft"}
        action={updateListingAction.bind(null, listing.id)}
        categories={categories}
        locations={locations}
        maxImages={settings.maxImagesPerListing}
        approvalRequired={settings.listingApprovalRequired}
        canWhatsapp={user.profile.whatsappEnabled && Boolean(user.profile.phone)}
        defaults={{
          title: listing.title,
          description: listing.description,
          price: String(listing.price),
          categoryId: listing.categoryId,
          condition: listing.condition,
          locationId: listing.locationId ?? "",
          isNegotiable: listing.isNegotiable,
          contactPreference: listing.contactPreference,
          chowdeckDelivery: listing.chowdeckDelivery,
          images: listing.images,
        }}
      />
    </>
  );
}
