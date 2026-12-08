import { SiteHeader } from "@/components/layout/site-header";
import { Suspense } from "react";
import { DashboardNav, DashboardNavLinks } from "@/components/dashboard/dashboard-nav";
import { BottomNav, BottomNavFallback } from "@/components/layout/bottom-nav";
import { PullToRefresh } from "@/components/layout/pull-to-refresh";

/**
 * Dashboard frame. It deliberately does NOT read the session here: each page
 * calls requireUser() inside the Suspense boundary created by loading.tsx,
 * so the frame renders instantly and the page streams in.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader showCategories={false} />
      {/* grid-cols-[minmax(0,1fr)] on phones stops the scrolling tab bar from stretching the page wider than the screen. */}
      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-[minmax(0,1fr)] gap-5 px-4 py-5 sm:px-6 md:grid-cols-[200px_minmax(0,1fr)] md:gap-10 md:py-10 lg:px-8">
        <aside className="min-w-0 md:sticky md:top-24 md:self-start">
          <Suspense fallback={<DashboardNavLinks pathname="" />}>
            <DashboardNav />
          </Suspense>
        </aside>
        <main id="main" className="min-w-0">
          {children}
        </main>
      </div>
      <Suspense fallback={<BottomNavFallback />}>
        <BottomNav />
      </Suspense>
      <PullToRefresh />
    </>
  );
}
