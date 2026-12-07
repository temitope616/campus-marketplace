import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { featuredPackages, products, wallets } from "@/db/schema";

export type FeaturedPackage = { id: string; name: string; durationDays: number; priceKobo: number; isActive: boolean };

export async function getActivePackages(): Promise<FeaturedPackage[]> {
  return db
    .select({ id: featuredPackages.id, name: featuredPackages.name, durationDays: featuredPackages.durationDays, priceKobo: featuredPackages.priceKobo, isActive: featuredPackages.isActive })
    .from(featuredPackages)
    .where(eq(featuredPackages.isActive, true))
    .orderBy(asc(featuredPackages.sortOrder), asc(featuredPackages.durationDays));
}

export async function getAllPackages(): Promise<FeaturedPackage[]> {
  return db
    .select({ id: featuredPackages.id, name: featuredPackages.name, durationDays: featuredPackages.durationDays, priceKobo: featuredPackages.priceKobo, isActive: featuredPackages.isActive })
    .from(featuredPackages)
    .orderBy(asc(featuredPackages.sortOrder), asc(featuredPackages.durationDays));
}

/** The seller's own listing plus their wallet balance, for the promote page. */
export async function getPromoteContext(userId: string, productId: string) {
  const [listing] = await db
    .select({ id: products.id, title: products.title, status: products.status, featuredUntil: products.featuredUntil })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.sellerId, userId), isNull(products.deletedAt)));
  if (!listing) return null;
  const [wallet] = await db.select({ balance: wallets.balanceKobo }).from(wallets).where(eq(wallets.userId, userId));
  return { listing, balanceKobo: wallet?.balance ?? 0 };
}
