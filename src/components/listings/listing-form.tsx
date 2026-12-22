"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Eye, Info, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { FormAlert, SubmitButton } from "@/components/forms/form-controls";
import { initialFormState, type FormState } from "@/lib/form-state";
import { conditionHints, conditionLabels, conditions, type Condition } from "@/lib/listing-constants";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/utils";
import { parseNairaInput } from "@/features/listings/schemas";
import { ListingImage } from "./listing-image";
import { PhotoUploader, type Photo } from "./photo-uploader";

type Option = { id: string; name: string };

export type ListingFormDefaults = {
  title: string;
  description: string;
  price: string;
  quantity: string;
  categoryId: string;
  condition: Condition | "";
  locationId: string;
  isNegotiable: boolean;
  contactPreference: "in_app" | "in_app_and_whatsapp";
  chowdeckDelivery: boolean;
  images: string[];
};

const inputClass =
  "w-full rounded-lg border border-input bg-card px-3 text-sm outline-none transition-[border-color,box-shadow] focus:border-ring focus:ring-3 focus:ring-ring/15 aria-invalid:border-destructive";

export function ListingForm({
  action,
  defaults,
  categories,
  locations,
  maxImages,
  approvalRequired,
  canWhatsapp,
  mode,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults: ListingFormDefaults;
  categories: Option[];
  locations: Option[];
  maxImages: number;
  approvalRequired: boolean;
  canWhatsapp: boolean;
  mode: "create" | "edit-draft" | "edit-live";
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const [title, setTitle] = useState(defaults.title);
  const [description, setDescription] = useState(defaults.description);
  const [price, setPrice] = useState(defaults.price);
  const [quantity, setQuantity] = useState(defaults.quantity);
  const [categoryId, setCategoryId] = useState(defaults.categoryId);
  const [condition, setCondition] = useState<Condition | "">(defaults.condition);
  const [locationId, setLocationId] = useState(defaults.locationId);
  const [negotiable, setNegotiable] = useState(defaults.isNegotiable);
  const [contact, setContact] = useState(defaults.contactPreference);
  const [photos, setPhotos] = useState<Photo[]>(defaults.images.map((publicId) => ({ key: publicId, publicId })));

  const e = state.fieldErrors ?? {};
  const uploading = photos.some((p) => !p.publicId && !p.error);
  const readyImages = photos.filter((p) => p.publicId).map((p) => p.publicId!);
  const parsedPrice = parseNairaInput(price);
  const submitLabel = mode === "edit-live" ? "Save changes" : approvalRequired ? "Submit for review" : "Publish listing";

  const preview = (
    <ListingPreview
      title={title}
      price={parsedPrice}
      negotiable={negotiable}
      condition={condition}
      location={locations.find((l) => l.id === locationId)?.name}
      photo={photos[0]}
    />
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <form action={formAction} className="space-y-6" noValidate>
        <FormAlert state={state} />
        <input type="hidden" name="images" value={JSON.stringify(readyImages)} />

        <Section title="Photos" description={`Up to ${maxImages}. Show the item from different angles, and any faults.`}>
          <PhotoUploader photos={photos} onChange={setPhotos} max={maxImages} error={e.images?.[0]} />
        </Section>

        <Section title="About the item">
          <div className="space-y-5">
            <FieldWrap label="Title" error={e.title?.[0]} hint="Include brand, model and key detail, e.g. “HP EliteBook 840 G5, 8GB RAM, 256GB SSD”">
              {(id, invalid) => (
                <input
                  id={id}
                  name="title"
                  value={title}
                  onChange={(ev) => setTitle(ev.target.value)}
                  maxLength={100}
                  aria-invalid={invalid}
                  className={cn(inputClass, "h-11")}
                />
              )}
            </FieldWrap>

            <div className="grid gap-5 sm:grid-cols-2">
              <FieldWrap label="Category" error={e.categoryId?.[0]}>
                {(id, invalid) => (
                  <select id={id} name="categoryId" value={categoryId} onChange={(ev) => setCategoryId(ev.target.value)} aria-invalid={invalid} className={cn(inputClass, "h-11")}>
                    <option value="" disabled>
                      Choose a category
                    </option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </FieldWrap>
              <FieldWrap label="Location" optional hint="Where buyers can meet you or see the item">
                {(id) => (
                  <select id={id} name="locationId" value={locationId} onChange={(ev) => setLocationId(ev.target.value)} className={cn(inputClass, "h-11")}>
                    <option value="">Not specified</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                )}
              </FieldWrap>
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">Condition</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {conditions.map((c) => (
                  <label
                    key={c}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/25",
                      condition === c ? "border-primary bg-brand-tint/60" : "border-border hover:bg-muted"
                    )}
                  >
                    <input type="radio" name="condition" value={c} checked={condition === c} onChange={() => setCondition(c)} className="mt-0.5 accent-[var(--primary)]" />
                    <span>
                      <span className="block text-sm font-medium">{conditionLabels[c]}</span>
                      <span className="block text-xs text-muted-foreground">{conditionHints[c]}</span>
                    </span>
                  </label>
                ))}
              </div>
              {e.condition && <p className="mt-1.5 text-xs font-medium text-destructive">{e.condition[0]}</p>}
            </fieldset>

            <FieldWrap label="Description" error={e.description?.[0]} hint={`${description.trim().length}/5000 · What's included? How old is it? Any faults? Why are you selling?`}>
              {(id, invalid) => (
                <textarea
                  id={id}
                  name="description"
                  value={description}
                  onChange={(ev) => setDescription(ev.target.value)}
                  rows={6}
                  maxLength={5000}
                  aria-invalid={invalid}
                  className={cn(inputClass, "py-2.5 leading-relaxed")}
                />
              )}
            </FieldWrap>
          </div>
        </Section>

        <Section title="Price and quantity">
          <div className="grid gap-5 sm:grid-cols-2">
            <FieldWrap label="Price (₦)" error={e.price?.[0]} hint={parsedPrice ? `Buyers will see ${formatNaira(parsedPrice)}` : "e.g. 25000 or 25k"}>
              {(id, invalid) => (
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">₦</span>
                  <input
                    id={id}
                    name="price"
                    inputMode="numeric"
                    value={price}
                    onChange={(ev) => setPrice(ev.target.value)}
                    aria-invalid={invalid}
                    className={cn(inputClass, "h-11 pl-7 tabular")}
                  />
                </div>
              )}
            </FieldWrap>
            <FieldWrap label="Quantity available" error={e.quantity?.[0]} hint={Number(quantity) > 1 ? `Buyers can buy up to ${quantity} pieces; each costs ${parsedPrice ? formatNaira(parsedPrice) : "the price above"}.` : "How many identical pieces you have (e.g. 5 pairs of the same shoe)."}>
              {(id, invalid) => (
                <div className="flex h-11 items-stretch overflow-hidden rounded-lg border border-input bg-card focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/15">
                  <button type="button" aria-label="Fewer" onClick={() => setQuantity(String(Math.max(1, (Number(quantity) || 1) - 1)))} className="w-11 text-lg font-medium hover:bg-muted">−</button>
                  <input
                    id={id}
                    name="quantity"
                    inputMode="numeric"
                    value={quantity}
                    onChange={(ev) => setQuantity(ev.target.value.replace(/D/g, "").slice(0, 3))}
                    aria-invalid={invalid}
                    className="min-w-0 flex-1 bg-transparent text-center text-sm tabular outline-none"
                  />
                  <button type="button" aria-label="More" onClick={() => setQuantity(String(Math.min(999, (Number(quantity) || 0) + 1)))} className="w-11 text-lg font-medium hover:bg-muted">+</button>
                </div>
              )}
            </FieldWrap>
            <label className="flex items-center gap-3 self-end rounded-lg border border-border p-3 sm:col-span-2 sm:h-11">
              <input type="checkbox" name="isNegotiable" checked={negotiable} onChange={(ev) => setNegotiable(ev.target.checked)} className="size-4 accent-[var(--primary)]" />
              <span className="text-sm font-medium">Price is negotiable</span>
            </label>
          </div>
        </Section>

        <Section title="How buyers contact you">
          <div className="space-y-2">
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3">
              <input type="radio" name="contactPreference" value="in_app" checked={contact === "in_app"} onChange={() => setContact("in_app")} className="mt-0.5 accent-[var(--primary)]" />
              <span>
                <span className="block text-sm font-medium">CampusCycle chat only</span>
                <span className="block text-xs text-muted-foreground">Your phone number stays private.</span>
              </span>
            </label>
            <label className={cn("flex items-start gap-3 rounded-lg border border-border p-3", canWhatsapp ? "cursor-pointer" : "opacity-60")}>
              <input
                type="radio"
                name="contactPreference"
                value="in_app_and_whatsapp"
                disabled={!canWhatsapp}
                checked={contact === "in_app_and_whatsapp"}
                onChange={() => setContact("in_app_and_whatsapp")}
                className="mt-0.5 accent-[var(--primary)]"
              />
              <span>
                <span className="block text-sm font-medium">Chat and WhatsApp</span>
                <span className="block text-xs text-muted-foreground">
                  {canWhatsapp ? (
                    "Signed-in students can also open WhatsApp with you. Your number is never shown on the page."
                  ) : (
                    <>
                      Turn on WhatsApp contact and add your number in{" "}
                      <Link href="/dashboard/profile" className="font-medium text-primary hover:underline">
                        your profile
                      </Link>{" "}
                      first.
                    </>
                  )}
                </span>
              </span>
            </label>
          </div>
        </Section>

        <Section title="Delivery" description="The buyer chooses at checkout.">
          {/* Every listing supports both options; the BUYER picks meetup or Chowdeck delivery when paying. */}
          <input type="hidden" name="chowdeckDelivery" value="on" />
          <p className="rounded-lg border border-border p-3 text-sm text-muted-foreground">
            Buyers can choose to <span className="font-medium text-foreground">meet you on Ojo campus</span> or get it{" "}
            <span className="font-medium text-foreground">delivered by a Chowdeck rider</span> (they pay for it). If they pick delivery, tap &ldquo;Request a rider&rdquo; on the order when the item is ready, within 3 days. CampusCycle books and pays the rider, who collects from your saved address (you can change it for that order). Be there when the rider comes: a missed pickup means the re-booking comes off your payout.
          </p>
        </Section>

        {approvalRequired && mode !== "edit-live" && (
          <p className="flex items-start gap-2 rounded-lg bg-muted px-3.5 py-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" />
            Our team checks every new listing to keep CampusCycle safe. Most are live within a few hours.
          </p>
        )}
        {approvalRequired && mode === "edit-live" && (
          <p className="flex items-start gap-2 rounded-lg bg-muted px-3.5 py-3 text-sm text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" />
            Changing the title, description or photos sends the listing for a quick re-check. Price, quantity and condition changes go live straight away.
          </p>
        )}

        {/* Phones: one compact row pinned to the bottom (preview icon · draft · submit). */}
        <div className="sticky bottom-0 z-10 -mx-4 flex items-center gap-2 border-t border-border bg-background/95 px-4 py-2.5 backdrop-blur sm:static sm:mx-0 sm:justify-end sm:border-0 sm:bg-transparent sm:p-0">
          <Sheet>
            <SheetTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0 lg:hidden" aria-label="Preview listing">
                <Eye />
              </Button>
            </SheetTrigger>
            <SheetContent side="bottom" className="rounded-t-2xl px-5 pb-8">
              <SheetHeader className="px-0">
                <SheetTitle>How buyers will see it</SheetTitle>
                <SheetDescription className="sr-only">Listing preview</SheetDescription>
              </SheetHeader>
              <div className="mx-auto w-full max-w-xs">{preview}</div>
            </SheetContent>
          </Sheet>
          {mode !== "edit-live" && (
            <SubmitButton name="intent" value="draft" variant="outline" disabled={uploading} pendingLabel="Saving…" className="h-11 shrink-0 px-3 sm:px-4">
              <span className="sm:hidden">Draft</span>
              <span className="hidden sm:inline">Save draft</span>
            </SubmitButton>
          )}
          <SubmitButton name="intent" value="submit" disabled={uploading} pendingLabel="Saving…" className="h-11 min-w-0 flex-1 sm:min-w-44 sm:flex-none">
            {uploading ? "Waiting for photos…" : submitLabel}
          </SubmitButton>
        </div>
      </form>

      <aside className="hidden lg:block">
        <div className="sticky top-24 space-y-3">
          <p className="text-sm font-semibold">Preview</p>
          {preview}
          <p className="text-xs text-muted-foreground">This is how your listing appears in search results.</p>
        </div>
      </aside>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-card sm:p-6">
      <h2 className="font-sans text-base font-semibold tracking-normal">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function FieldWrap({
  label,
  hint,
  error,
  optional,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: (id: string, invalid: boolean) => React.ReactNode;
}) {
  const id = `f-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {optional && <span className="ml-1 font-normal text-muted-foreground">(optional)</span>}
      </label>
      {children(id, Boolean(error))}
      {error ? <p className="text-xs font-medium text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function ListingPreview({
  title,
  price,
  negotiable,
  condition,
  location,
  photo,
}: {
  title: string;
  price: number | null;
  negotiable: boolean;
  condition: Condition | "";
  location?: string;
  photo?: Photo;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <div className="relative aspect-[4/3] bg-muted">
        {photo?.preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local preview of the user's own file
          <img src={photo.preview} alt="" className="size-full object-cover" />
        ) : (
          <ListingImage publicId={photo?.publicId ?? null} alt="" sizes="320px" />
        )}
      </div>
      <div className="space-y-1 p-3.5">
        <p className="flex items-baseline gap-1.5">
          <span className="tabular text-[1.0625rem] font-semibold">{price ? formatNaira(price) : "₦—"}</span>
          {negotiable && <span className="text-[0.6875rem] font-medium text-muted-foreground">Negotiable</span>}
        </p>
        <p className="line-clamp-2 text-sm font-medium">{title || "Your item title"}</p>
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          {condition ? conditionLabels[condition] : "Condition"}
          {location && (
            <>
              <span>·</span>
              <MapPin className="size-3" />
              <span className="truncate">{location}</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
