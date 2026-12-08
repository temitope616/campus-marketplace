import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { SearchBar } from "./search-bar";
import { CategoryRail } from "./category-rail";
import { HeaderActions, HeaderActionsFallback } from "./header-actions";
import { mainNav } from "@/lib/site-config";

export function SiteHeader({ showCategories = true }: { showCategories?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur-xl backdrop-saturate-150 supports-[backdrop-filter]:bg-background/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8">
        <Logo />

        <SearchBar className="mx-2 hidden max-w-md md:block lg:mx-6" />

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {mainNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="relative whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors after:absolute after:inset-x-3 after:bottom-1 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:text-foreground hover:after:scale-x-100"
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
