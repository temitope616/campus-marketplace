import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { SearchBar } from "./search-bar";
import { CategoryRail } from "./category-rail";
import { HeaderActions, HeaderActionsFallback } from "./header-actions";
import { mainNav } from "@/lib/site-config";

export function SiteHeader({ showCategories = true }: { showCategories?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <Logo />

        <SearchBar className="mx-2 hidden max-w-md md:block lg:mx-6" />

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {mainNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <Suspense fallback={<HeaderActionsFallback />}>
          <HeaderActions />
        </Suspense>
      </div>

      <div className="px-4 pb-3 sm:px-6 md:hidden">
        <SearchBar />
      </div>

      {showCategories && (
        <div className="hidden md:block">
          <CategoryRail />
        </div>
      )}
    </header>
  );
}
