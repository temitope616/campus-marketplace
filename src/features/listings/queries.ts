/**
 * Read-side of listings.
 * Public queries use "use cache" (tag "listings") so pages are fast; every
 * mutation that changes what the public sees calls updateTag("listings").
 */
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  campusLocations,
  categories,
  favourites,
  productImages,
  products,
  profiles,
  user,
} from "@/db/schema";
import { conditions, PAGE_SIZE, type Condition, type SortOption } from "@/lib/listing-constants";

export type ListingCard = {
  id: string;
  title: string;
  price: number;
  condition: Condition;
  isNegotiable: boolean;
  publishedAt: Date | null;
  featured: boolean;
  locationName: string | null;
  categoryName: string;
  image: string | null; // Cloudinary public_id of the cover photo
  seller: { id: string; name: string; verified: boolean };
};

/* ------------------------------------------------------------------ */
/* Shared building blocks                                              */
/* ------------------------------------------------------------------ */

const coverImage = sql<string | null>`(
  SELECT ${productImages.publicId} FROM ${productImages}
  WHERE ${productImages.productId} = ${products.id}
  ORDER BY ${productImages.position} LIMIT 1
)`;

const isFeatured = sql<boolean>`COALESCE(${products.featuredUntil} > now(), false)`;

/** Seller can trade: not banned (or ban has expired). */
const sellerInGoodStanding = sql`(COALESCE(${user.banned}, false) = false OR ${user.banExpires} < now())`;

/** Listings anyone may see. */
const publiclyVisible = and(eq(products.status, "active"), isNull(products.deletedAt), sellerInGoodStanding);

const cardColumns = {
  id: products.id,
  title: products.title,
  price: products.price,
  condition: products.condition,
  isNegotiable: products.isNegotiable,
  publishedAt: products.publishedAt,
  featured: isFeatured,
  locationName: campusLocations.name,
  categoryName: categories.name,
  image: coverImage,
  sellerId: user.id,
  sellerName: user.name,
  sellerVerification: profiles.verificationStatus,
};

type CardRow = {
  id: string;
  title: string;
  price: number;
  condition: Condition;
  isNegotiable: boolean;
  publishedAt: Date | null;
  featured: boolean;
  locationName: string | null;
  categoryName: string;
  image: string | null;
  sellerId: string;
  sellerName: string;
  sellerVerification: string | null;
};

function toCard(r: CardRow): ListingCard {
  return {
    id: r.id,
    title: r.title,
    price: r.price,
    condition: r.condition,
    isNegotiable: r.isNegotiable,
    publishedAt: r.publishedAt,
    featured: Boolean(r.featured),
    locationName: r.locationName,
    categoryName: r.categoryName,
    image: r.image,
    seller: { id: r.sellerId, name: r.sellerName, verified: r.sellerVerification === "verified" },
  };
}

function cardQuery() {
  return db
    .select(cardColumns)
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .innerJoin(user, eq(user.id, products.sellerId))
    .leftJoin(profiles, eq(profiles.userId, products.sellerId))
    .leftJoin(campusLocations, eq(campusLocations.id, products.locationId));
}

/* ------------------------------------------------------------------ */
/* Categories & locations                                              */
/* ------------------------------------------------------------------ */

export type CategoryOption = { id: string; name: string; slug: string; icon: string; activeCount: number; coverPublicId?: string | null };

export async function getCategoriesWithCounts(): Promise<CategoryOption[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings", "categories");
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      icon: categories.icon,
      activeCount: sql<number>`(
        SELECT count(*)::int FROM ${products} p
        WHERE p.category_id = "categories"."id" AND p.status = 'active' AND p.deleted_at IS NULL
      )`,
      coverPublicId: sql<string | null>`(
        SELECT pi.public_id FROM ${productImages} pi
        JOIN ${products} p ON p.id = pi.product_id
        WHERE p.category_id = "categories"."id" AND p.status = 'active' AND p.deleted_at IS NULL AND pi.position = 0
        ORDER BY p.published_at DESC NULLS LAST
        LIMIT 1
      )`,
    })
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  return rows;
}

export async function getActiveLocations(): Promise<{ id: string; name: string }[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("locations");
  return db
    .select({ id: campusLocations.id, name: campusLocations.name })
    .from(campusLocations)
    .where(eq(campusLocations.isActive, true))
    .orderBy(asc(campusLocations.sortOrder), asc(campusLocations.name));
}

/* ------------------------------------------------------------------ */
/* Marketplace search                                                  */
/* ------------------------------------------------------------------ */

export type ListingFilters = {
  q?: string;
  category?: string; // slug
  conditions?: Condition[];
  min?: number;
  max?: number;
  sort?: SortOption;
  page?: number;
};

/** Parse URL search params into safe, typed filters. */
export function parseFilters(params: Record<string, string | string[] | undefined>): ListingFilters {
  const one = (k: string) => {
    const v = params[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const num = (k: string) => {
    const n = Number(one(k)?.replace(/[^\d]/g, ""));
    return Number.isFinite(n) && n > 0 ? Math.min(n, 50_000_000) : undefined;
  };
  const conditionParam = one("condition")?.split(",").filter((c): c is Condition => (conditions as readonly string[]).includes(c));
  const sort = one("sort");
  const page = Math.max(1, Math.min(500, Number(one("page")) || 1));

  return {
    q: one("q")?.slice(0, 100),
    category: one("category")?.slice(0, 60),
    conditions: conditionParam?.length ? conditionParam : undefined,
    min: num("min"),
    max: num("max"),
    sort: sort === "price_asc" || sort === "price_desc" ? sort : "newest",
    page,
  };
}

export type SearchResult = { items: ListingCard[]; total: number; page: number; pageCount: number };

export async function searchListings(filters: ListingFilters): Promise<SearchResult> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings");

  const where: (SQL | undefined)[] = [publiclyVisible];

  if (filters.q) {
    // Full-text search for whole words, plus a simple "contains" match so partial words ("iph") still work.
    const like = `%${filters.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    where.push(
      or(
        sql`${products.searchVector} @@ websearch_to_tsquery('english', ${filters.q})`,
        ilike(products.title, like)
      )
    );
  }
  if (filters.category) where.push(eq(categories.slug, filters.category));
  if (filters.conditions?.length) where.push(inArray(products.condition, filters.conditions));
  if (filters.min) where.push(gte(products.price, filters.min));
  if (filters.max) where.push(lte(products.price, filters.max));

  const condition = and(...where);
  const order =
    filters.sort === "price_asc"
      ? [asc(products.price), desc(products.publishedAt)]
      : filters.sort === "price_desc"
        ? [desc(products.price), desc(products.publishedAt)]
        : [desc(products.publishedAt)];

  const page = filters.page ?? 1;
  const [rows, [{ total }]] = await Promise.all([
    cardQuery()
      .where(condition)
      // Sponsored listings first (clearly labelled in the UI), then the chosen order.
      .orderBy(desc(isFeatured), ...order)
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .innerJoin(user, eq(user.id, products.sellerId))
      .where(condition),
  ]);

  return { items: rows.map(toCard), total, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/* ------------------------------------------------------------------ */
/* Homepage rails                                                      */
/* ------------------------------------------------------------------ */

export async function getRecentListings(limit = 8): Promise<ListingCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings");
  const rows = await cardQuery().where(publiclyVisible).orderBy(desc(products.publishedAt)).limit(limit);
  return rows.map(toCard);
}

export async function getFeaturedListings(limit = 4): Promise<ListingCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings");
  const rows = await cardQuery()
    .where(and(publiclyVisible, sql`${products.featuredUntil} > now()`))
    .orderBy(sql`random()`)
    .limit(limit);
  return rows.map(toCard);
}

/* ------------------------------------------------------------------ */
/* Product page                                                        */
/* ------------------------------------------------------------------ */

export type ListingDetail = ListingCard & {
  description: string;
  status: string;
  /** Pieces still available to buy. */
  quantity: number;
  categoryId: string;
  categorySlug: string;
  contactPreference: "in_app" | "in_app_and_whatsapp";
  chowdeckDelivery: boolean;
  images: { publicId: string; width: number | null; height: number | null }[];
  seller: ListingCard["seller"] & { image: string | null; memberSince: Date; activeListings: number; whatsapp: boolean };
};

/** A publicly visible listing (or null). Cached per id. */
export async function getPublicListing(id: string): Promise<ListingDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings", `listing:${id}`);

  const [row] = await db
    .select({
      ...cardColumns,
      description: products.description,
      status: products.status,
      quantity: products.quantity,
      categoryId: products.categoryId,
      categorySlug: categories.slug,
      contactPreference: products.contactPreference,
      chowdeckDelivery: products.chowdeckDelivery,
      sellerImage: user.image,
      sellerSince: user.createdAt,
      sellerWhatsapp: profiles.whatsappEnabled,
      sellerHasPhone: sql<boolean>`${profiles.phone} IS NOT NULL`,
      sellerActive: sql<number>`(
        SELECT count(*)::int FROM ${products} p2
        WHERE p2.seller_id = ${products.sellerId} AND p2.status = 'active' AND p2.deleted_at IS NULL
      )`,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .innerJoin(user, eq(user.id, products.sellerId))
    .leftJoin(profiles, eq(profiles.userId, products.sellerId))
    .leftJoin(campusLocations, eq(campusLocations.id, products.locationId))
    .where(and(eq(products.id, id), isNull(products.deletedAt), sellerInGoodStanding, inArray(products.status, ["active", "sold"])));

  if (!row) return null;

  const images = await db
    .select({ publicId: productImages.publicId, width: productImages.width, height: productImages.height })
    .from(productImages)
    .where(eq(productImages.productId, id))
    .orderBy(asc(productImages.position));

  const card = toCard(row);
  return {
    ...card,
    description: row.description,
    status: row.status,
    quantity: row.quantity,
    categoryId: row.categoryId,
    categorySlug: row.categorySlug,
    contactPreference: row.contactPreference,
    chowdeckDelivery: row.chowdeckDelivery,
    images,
    seller: {
      ...card.seller,
      image: row.sellerImage,
      memberSince: row.sellerSince,
      activeListings: row.sellerActive,
      // WhatsApp shown only if the seller allowed it on their profile, on this listing, and has a phone.
      whatsapp: Boolean(row.sellerWhatsapp && row.sellerHasPhone && row.contactPreference === "in_app_and_whatsapp"),
    },
  };
}

export async function getRelatedListings(id: string, categoryId: string, limit = 4): Promise<ListingCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("listings");
  const rows = await cardQuery()
    .where(and(publiclyVisible, eq(products.categoryId, categoryId), ne(products.id, id)))
    .orderBy(desc(products.publishedAt))
    .limit(limit);
  return rows.map(toCard);
}

/* ------------------------------------------------------------------ */
/* Per-user (never cached on the server)                               */
/* ------------------------------------------------------------------ */

/** Which of these listings has the user saved? */
export async function getFavouriteIds(userId: string | undefined, productIds: string[]): Promise<Set<string>> {
  if (!userId || productIds.length === 0) return new Set();
  const rows = await db
    .select({ productId: favourites.productId })
    .from(favourites)
    .where(and(eq(favourites.userId, userId), inArray(favourites.productId, productIds)));
  return new Set(rows.map((r) => r.productId));
}

export type FavouriteItem = ListingCard & { priceAtSave: number | null; savedAt: Date; status: string };

export async function getUserFavourites(userId: string): Promise<FavouriteItem[]> {
  const rows = await db
    .select({ ...cardColumns, priceAtSave: favourites.priceAtSave, savedAt: favourites.createdAt, status: products.status })
    .from(favourites)
    .innerJoin(products, eq(products.id, favourites.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .innerJoin(user, eq(user.id, products.sellerId))
    .leftJoin(profiles, eq(profiles.userId, products.sellerId))
    .leftJoin(campusLocations, eq(campusLocations.id, products.locationId))
    .where(and(eq(favourites.userId, userId), isNull(products.deletedAt)))
    .orderBy(desc(favourites.createdAt));
  return rows.map((r) => ({ ...toCard(r), priceAtSave: r.priceAtSave, savedAt: r.savedAt, status: r.status }));
}

export type MyListing = {
  id: string;
  title: string;
  price: number;
  quantity: number;
  status: "draft" | "pending" | "active" | "paused" | "sold" | "rejected" | "removed";
  rejectionReason: string | null;
  image: string | null;
  viewCount: number;
  saves: number;
  chats: number;
  createdAt: Date;
  publishedAt: Date | null;
  featured: boolean;
};

export async function getMyListings(userId: string): Promise<MyListing[]> {
  return db
    .select({
      id: products.id,
      title: products.title,
      price: products.price,
      quantity: products.quantity,
      status: products.status,
      rejectionReason: products.rejectionReason,
      image: coverImage,
      viewCount: products.viewCount,
      saves: sql<number>`(SELECT count(*)::int FROM favourites f WHERE f.product_id = ${products.id})`,
      chats: sql<number>`(SELECT count(*)::int FROM conversations c WHERE c.product_id = ${products.id})`,
      createdAt: products.createdAt,
      publishedAt: products.publishedAt,
      featured: isFeatured,
    })
    .from(products)
    .where(and(eq(products.sellerId, userId), isNull(products.deletedAt)))
    .orderBy(desc(products.updatedAt));
}

export type EditableListing = {
  id: string;
  title: string;
  description: string;
  price: number;
  quantity: number;
  categoryId: string;
  condition: Condition;
  locationId: string | null;
  isNegotiable: boolean;
  contactPreference: "in_app" | "in_app_and_whatsapp";
  chowdeckDelivery: boolean;
  status: MyListing["status"];
  images: string[];
};

/** A listing the user owns, for the edit form. */
export async function getEditableListing(userId: string, id: string): Promise<EditableListing | null> {
  const [row] = await db
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.sellerId, userId), isNull(products.deletedAt)));
  if (!row || row.status === "removed") return null;
  const images = await db
    .select({ publicId: productImages.publicId })
    .from(productImages)
    .where(eq(productImages.productId, id))
    .orderBy(asc(productImages.position));
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    price: row.price,
    quantity: row.quantity,
    categoryId: row.categoryId,
    condition: row.condition,
    locationId: row.locationId,
    isNegotiable: row.isNegotiable,
    contactPreference: row.contactPreference,
    chowdeckDelivery: row.chowdeckDelivery,
    status: row.status,
    images: images.map((i) => i.publicId),
  };
}

/** Seller-only preview of their own listing (any status), for the product page. */
export async function getOwnListingStatus(userId: string, id: string) {
  const [row] = await db
    .select({ status: products.status, rejectionReason: products.rejectionReason })
    .from(products)
    .where(and(eq(products.id, id), eq(products.sellerId, userId), isNull(products.deletedAt)));
  return row ?? null;
}
