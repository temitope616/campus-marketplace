"use client";

import { useState } from "react";
import Link from "next/link";
import { LayoutDashboard, LogOut, Menu, Package, Plus, Settings, Shield, ShoppingCart, UserRound, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { LogoMark } from "@/components/brand/logo";
import { UserAvatar } from "@/components/shared/user-avatar";
import { ThemeSegmented } from "@/components/theme/theme-toggle";
import { logoutAction } from "@/features/auth/actions";
import { defaultCategories, mainNav } from "@/lib/site-config";
import type { HeaderUser } from "./user-menu";

const rowClass = "flex h-11 items-center gap-3 rounded-md px-2 text-[0.9375rem] font-medium hover:bg-muted";

export function MobileMenu({ user }: { user: HeaderUser | null }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[88vw] max-w-sm gap-0 overflow-y-auto p-0">
        <SheetHeader className="border-b border-border px-5 py-4">
          <SheetTitle className="flex items-center gap-2 font-heading">
            <LogoMark className="size-7" />
            CampusCycle
          </SheetTitle>
          <SheetDescription className="sr-only">Site navigation</SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-2 px-5 py-5">
          {user && (
            <div className="mb-2 flex items-center gap-3">
              <UserAvatar name={user.name} image={user.image} className="size-10" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
            </div>
          )}
          <Button asChild size="lg" onClick={close}>
            <Link href="/sell">
              <Plus data-icon="inline-start" />
              Start selling
            </Link>
          </Button>
          {!user && (
            <div className="grid grid-cols-2 gap-2">
              <Button asChild variant="outline" onClick={close}>
                <Link href="/login">Log in</Link>
              </Button>
              <Button asChild variant="secondary" onClick={close}>
                <Link href="/register">Create account</Link>
              </Button>
            </div>
          )}
        </div>

        {user && (
          <>
            <Separator />
            <nav aria-label="Account" className="px-3 py-3">
              <Link href="/dashboard" onClick={close} className={rowClass}>
                <LayoutDashboard className="size-4 text-muted-foreground" /> Dashboard
              </Link>
              <Link href="/dashboard/wallet" onClick={close} className={rowClass}>
                <Wallet className="size-4 text-muted-foreground" /> Wallet
              </Link>
              <Link href="/cart" onClick={close} className={rowClass}>
                <ShoppingCart className="size-4 text-muted-foreground" /> Cart
              </Link>
              <Link href="/dashboard/orders" onClick={close} className={rowClass}>
                <Package className="size-4 text-muted-foreground" /> Orders
              </Link>
              <Link href="/dashboard/profile" onClick={close} className={rowClass}>
                <UserRound className="size-4 text-muted-foreground" /> Profile
              </Link>
              <Link href="/dashboard/settings" onClick={close} className={rowClass}>
                <Settings className="size-4 text-muted-foreground" /> Settings
              </Link>
              {user.isAdmin && (
                <Link href="/admin" onClick={close} className={rowClass}>
                  <Shield className="size-4 text-muted-foreground" /> Admin dashboard
                </Link>
              )}
              <form action={logoutAction}>
                <button type="submit" className={`${rowClass} w-full text-left`}>
                  <LogOut className="size-4 text-muted-foreground" /> Log out
                </button>
              </form>
            </nav>
          </>
        )}

        <Separator />

        <nav aria-label="Main" className="px-3 py-3">
          {mainNav.map((item) => (
            <Link key={item.href} href={item.href} onClick={close} className={rowClass}>
              {item.label}
            </Link>
          ))}
        </nav>

        <Separator />

        <div className="px-5 py-4">
          <p className="pb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">Appearance</p>
          <ThemeSegmented />
        </div>

        <Separator />

        <nav aria-label="Categories" className="px-3 py-3">
          <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">Categories</p>
          {defaultCategories.map(({ slug, name, icon: Icon }) => (
            <Link
              key={slug}
              href={`/marketplace?category=${slug}`}
              onClick={close}
              className="flex h-10 items-center gap-3 rounded-md px-2 text-sm text-foreground/85 hover:bg-muted"
            >
              <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
              {name}
            </Link>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
