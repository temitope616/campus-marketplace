import Link from "next/link";
import { Container, SectionHeading } from "@/components/shared/container";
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
        <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map(({ id, slug, name, icon, activeCount }) => {
            const Icon = getCategoryIcon(icon);
            return (
              <li key={id}>
                <Link
                  href={`/marketplace?category=${slug}`}
                  className="group flex h-full flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-card transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-raised focus-visible:ring-3 focus-visible:ring-ring/30 outline-none"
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
      </Container>
    </section>
  );
}
