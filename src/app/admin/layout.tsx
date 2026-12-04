import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Suspense } from "react";
import { AdminNav, AdminNavLinks } from "./admin-nav";

export const metadata = { title: { default: "Admin", template: "%s · Admin · CampusCycle" }, robots: { index: false } };

/**
 * Admin frame. Access is enforced by requireAdmin() in EVERY admin page and
 * action (plus the proxy redirect for guests) — never by hiding links.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/admin" className="flex items-center gap-2 font-heading font-semibold">
            <LogoMark className="size-7" />
            <span>Admin</span>
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <Link href="/" className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
              View site <ExternalLink className="size-3.5" />
            </Link>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Suspense fallback={<AdminNavLinks pathname="" />}>
            <AdminNav />
          </Suspense>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {children}
      </main>
    </div>
  );
}
