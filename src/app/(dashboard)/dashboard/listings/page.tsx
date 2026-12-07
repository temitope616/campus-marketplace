import type { Metadata } from "next";
import Link from "next/link";
import { Eye, Heart, Plus, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/page-header";
import { FormAlert } from "@/components/forms/form-controls";
import { Celebrate } from "@/components/fx/celebrate";
import { EmptyState } from "@/components/shared/empty-state";
import { ListingImage } from "@/components/listings/listing-image";
import { getMyListings, type MyListing } from "@/features/listings/queries";
import { formatDate, pluralize } from "@/lib/format";
import { listingStatusLabels } from "@/lib/listing-constants";
import { formatNaira } from "@/lib/money";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { ListingActionsMenu } from "./listing-actions-menu";

export const metadata: Metadata = { title: "My listings" };

const tabs = [
  { key: "all", label: "All" },
  { key: "active", label: "Live" },
  { key: "pending", label: "In review" },
  { key: "draft", label: "Drafts" },
  { key: "paused", label: "Paused" },
  { key: "sold", label: "Sold" },
  { key: "rejected", label: "Not approved" },
] as const;

const statusStyles: Record<MyListing["status"], string> = {
  active: "bg-brand-tint text-accent-foreground",
  pending: "bg-warning-tint text-warning",
  draft: "bg-muted text-muted-foreground",
  paused: "bg-muted text-muted-foreground",
  sold: "bg-foreground text-background",
  rejected: "bg-destructive/10 text-destructive",
  removed: "bg-destructive/10 text-destructive",
};

const createdMessages: Record<string, string> = {
  pending: "Listing submitted! Our team will review it shortly — we'll notify you when it's live.",
  active: "Your listing is live! Share it on WhatsApp to reach buyers faster.",
  draft: "Draft saved. Finish it whenever you're ready.",
};

export default async function MyListingsPage({ searchParams }: PageProps<"/dashboard/listings">) {
  const user = await requireUser("/dashboard/listings");
  const [params, listings] = await Promise.all([searchParams, getMyListings(user.id)]);
  const tab = (typeof params.tab === "string" && tabs.some((t) => t.key === params.tab) ? params.tab : "all") as (typeof tabs)[number]["key"];
  const visible = tab === "all" ? listings : listings.filter((l) => l.status === tab);
  const count = (key: string) => (key === "all" ? listings.length : listings.filter((l) => l.status === key).length);

  const live = listings.filter((l) => l.status === "active");
  const totalViews = live.reduce((sum, l) => sum + l.viewCount, 0);
  const totalSaves = live.reduce((sum, l) => sum + l.saves, 0);

  const created = typeof params.created === "string" ? createdMessages[params.created] : undefined;
  const updated =
    typeof params.updated === "string"
      ? params.updated === "pending"
        ? "Changes saved and sent for a quick review."
        : "Changes saved."
      : undefined;

  return (
    <>
      <PageHeader
        title="My listings"
        description="Manage what you're selling."
        action={
          <Button asChild>
            <Link href="/sell">
              <Plus data-icon="inline-start" /> New listing
            </Link>
          </Button>
        }
      />

      {created && <Celebrate />}
      {(created || updated) && <FormAlert className="mb-5" state={{ status: "success", message: created ?? updated }} />}

      {listings.length > 0 && (
        <div className="mb-5 grid grid-cols-3 gap-3">
          <Stat label="Live listings" value={live.length} />
          <Stat label="Views" value={totalViews} icon={Eye} />
          <Stat label="Saves" value={totalSaves} icon={Heart} />
        </div>
      )}

      {listings.length === 0 ? (
        <EmptyState
          icon={Store}
          title="You haven't listed anything yet"
          description="Turn the things you no longer use into cash. It takes about two minutes and listing is free."
          action={
            <Button asChild>
              <Link href="/sell">List your first item</Link>
            </Button>
          }
        />
      ) : (
        <>
          <nav aria-label="Filter by status" className="no-scrollbar -mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {tabs.map((t) => {
              const n = count(t.key);
              if (t.key !== "all" && n === 0) return null;
              return (
                <Link
                  key={t.key}
                  href={t.key === "all" ? "/dashboard/listings" : `/dashboard/listings?tab=${t.key}`}
                  aria-current={tab === t.key ? "page" : undefined}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
                    tab === t.key ? "border-primary bg-brand-tint text-accent-foreground" : "border-border hover:bg-muted"
                  )}
                >
                  {t.label}
                  <span className="text-xs text-muted-foreground tabular">{n}</span>
                </Link>
              );
            })}
          </nav>

          {visible.length === 0 ? (
            <p className="rounded-xl border border-dashed border-input p-8 text-center text-sm text-muted-foreground">Nothing here.</p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-card">
              {visible.map((l) => (
                <li key={l.id} className="flex gap-3 p-3 sm:gap-4 sm:p-4">
                  <Link href={l.status === "active" || l.status === "sold" ? `/listings/${l.id}` : `/dashboard/listings/${l.id}/edit`} className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted sm:size-24">
                    <ListingImage publicId={l.image} alt={l.title} sizes="96px" />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium sm:text-[0.9375rem]">{l.title}</p>
                        <p className="tabular mt-0.5 font-semibold">{formatNaira(l.price)}</p>
                      </div>
                      <ListingActionsMenu listing={l} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className={cn("rounded-md px-1.5 py-0.5 font-semibold", statusStyles[l.status])}>{listingStatusLabels[l.status]}</span>
                      {l.featured && <span className="rounded-md bg-sponsored-tint px-1.5 py-0.5 font-semibold text-sponsored">Sponsored</span>}
                      {l.status === "active" && (
                        <>
                          <span className="inline-flex items-center gap-1">
                            <Eye className="size-3.5" /> {pluralize(l.viewCount, "view")}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Heart className="size-3.5" /> {pluralize(l.saves, "save")}
                          </span>
                        </>
                      )}
                      <span>{l.publishedAt ? `Listed ${formatDate(l.publishedAt)}` : `Created ${formatDate(l.createdAt)}`}</span>
                    </div>
                    {l.status === "rejected" && l.rejectionReason && (
                      <p className="mt-2 rounded-md bg-destructive/8 px-2.5 py-1.5 text-xs text-destructive">Reason: {l.rejectionReason}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function Stat({ label, value, icon: Icon }: { label: string; value: number; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3 shadow-card sm:p-4">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {Icon && <Icon className="size-3.5" />}
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tabular sm:text-2xl">{value.toLocaleString("en-NG")}</p>
    </div>
  );
}
