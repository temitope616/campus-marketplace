import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container, SectionHeading } from "@/components/shared/container";
import { ListingImage } from "@/components/listings/listing-image";
import { getCategoriesWithCounts } from "@/features/listings/queries";
import { getCategoryIcon } from "@/lib/category-icons";
import { pluralize } from "@/lib/format";

export async function CategoryGrid() {
  const categories = await getCategoriesWithCounts();

  return (
    <section className="py-14 sm:py-16">
      <Container className="cc-reveal">
        <SectionHeading
          eyebrow="Browse"
          title="Shop by category"
          description="Everything a student needs, from first-year textbooks to final-year laptops."
        />

        {/* Phones & tablets: simple grid. */}
        <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:hidden">
          {categories.map(({ id, slug, name, icon, activeCount }) => {
            const Icon = getCategoryIcon(icon);
            return (
              <li key={id}>
                <Link
                  href={`/marketplace?category=${slug}`}
                  className="group flex h-full flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-card transition-[border-color,box-shadow] outline-none hover:border-primary/40 hover:shadow-raised focus-visible:ring-3 focus-visible:ring-ring/30"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg bg-brand-tint text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span>
                    <span className="block text-sm leading-snug font-medium">{name}</span>
                    {activeCount > 0 && <span className="mt-0.5 block text-xs text-muted-foreground">{pluralize(activeCount, "item")}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Desktop: image accordion. Panels open on hover or keyboard focus. Photos come from real listings. */}
        <ul className="cc-accordion mt-8 hidden h-[22rem] gap-2 lg:flex">
          {categories.map(({ id, slug, name, icon, activeCount, coverPublicId }) => {
            const Icon = getCategoryIcon(icon);
            return (
              <li key={id} className="cc-accordion-item">
                <Link
                  href={`/marketplace?category=${slug}`}
                  className="group relative flex size-full overflow-hidden rounded-xl bg-panel text-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {coverPublicId ? (
                    <span className="cc-liquid absolute inset-0">
                      <ListingImage publicId={coverPublicId} alt="" sizes="(min-width: 1024px) 480px, 1px" />
                    </span>
                  ) : (
                    <span aria-hidden="true" className="cc-dither absolute inset-0" />
                  )}
                  <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/0" />

                  <span className="cc-accordion-label">
                    <Icon aria-hidden="true" className="size-5 shrink-0 text-panel-accent" />
                    <span className="font-medium">{name}</span>
                  </span>

                  <span className="cc-accordion-detail">
                    <Icon aria-hidden="true" className="size-7 text-panel-accent" />
                    <span className="mt-3 block font-heading text-2xl font-semibold">{name}</span>
                    <span className="mt-1 flex items-center gap-1.5 text-sm text-white/80">
                      {activeCount > 0 ? pluralize(activeCount, "item") + " for sale" : "Be the first to list here"}
                      <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
