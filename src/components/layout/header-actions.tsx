import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { getCurrentUser } from "@/lib/session";
import { getUnreadCounts } from "@/features/messaging/queries";
import { getCartCount } from "@/features/cart/queries";
import { HeaderBadges } from "./header-badges";
import { MobileMenu } from "./mobile-menu";
import { UserMenu } from "./user-menu";

/** Right side of the header. Reads the session, so it renders inside <Suspense>. */
export async function HeaderActions() {
  const user = await getCurrentUser();
  const headerUser = user
    ? { name: user.name, email: user.email, image: user.image, isAdmin: user.isAdmin }
    : null;
  const [counts, cart] = user ? await Promise.all([getUnreadCounts(user.id), getCartCount(user.id)]) : [null, 0];

  return (
    <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
      <ThemeToggle className="hidden sm:inline-flex" />
      {!headerUser && (
        <>
          <Button asChild variant="ghost" className="hidden sm:inline-flex">
            <Link href="/login">Log in</Link>
          </Button>
          <Button asChild variant="outline" className="hidden xl:inline-flex">
            <Link href="/register">Create account</Link>
          </Button>
        </>
      )}
      <Button asChild className="hidden sm:inline-flex">
        <Link href="/sell">
          <Plus data-icon="inline-start" />
          Start selling
        </Link>
      </Button>
      {headerUser && counts && <HeaderBadges initial={counts} cart={cart} />}
      {headerUser && (
        <div className="hidden sm:block">
          <UserMenu user={headerUser} />
        </div>
      )}
      <MobileMenu user={headerUser} />
    </div>
  );
}

/** Shown while the session loads: same size as the guest buttons, so nothing jumps. */
export function HeaderActionsFallback() {
  return (
    <div className="ml-auto flex items-center gap-2" aria-hidden="true">
      <div className="hidden h-10 w-20 rounded-lg bg-muted sm:block" />
      <div className="hidden h-10 w-36 rounded-lg bg-muted sm:block" />
      <div className="size-10 rounded-lg bg-muted lg:hidden" />
    </div>
  );
}
