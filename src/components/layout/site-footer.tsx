import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { CurrentYear } from "@/components/shared/current-year";
import { footerNav, siteConfig } from "@/lib/site-config";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-card">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)] lg:px-8">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            The student marketplace for {siteConfig.university.name}. {siteConfig.tagline}
          </p>
        </div>

        {Object.entries(footerNav).map(([heading, links]) => (
          <div key={heading}>
            <h2 className="font-sans text-sm font-semibold tracking-normal text-foreground">
              {heading}
            </h2>
            <ul className="mt-3 space-y-2.5">
              {links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>© <CurrentYear /> CampusCycle. Built for students, by a student.</p>
          <p>
            Not an official {siteConfig.university.shortName} service. Always meet in public places
            and inspect items before paying.
          </p>
        </div>
      </div>
    </footer>
  );
}
