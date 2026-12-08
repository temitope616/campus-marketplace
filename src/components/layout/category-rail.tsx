import Link from "next/link";
import { defaultCategories } from "@/lib/site-config";

export function CategoryRail() {
  return (
    <nav aria-label="Categories" className="border-t border-border/70">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ul className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto py-2">
          {defaultCategories.map(({ slug, name, icon: Icon }) => (
            <li key={slug} className="shrink-0">
              <Link
                href={`/marketplace?category=${slug}`}
                className="group cc-press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:bg-brand-tint hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/30 outline-none"
              >
                <Icon aria-hidden="true" className="size-3.5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:scale-110" />
                {name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
