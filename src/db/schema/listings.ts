/**
 * Categories, products (listings), images and favourites.
 */
import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { campusLocations, universities } from "./accounts";
import { contactPreference, productCondition, productStatus } from "./enums";

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

export const categories = pgTable("categories", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  slug: text().notNull().unique(),
  description: text(),
  /** Lucide icon name, e.g. "Laptop". */
  icon: text().notNull().default("Package"),
  sortOrder: integer().notNull().default(0),
  isActive: boolean().notNull().default(true),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const products = pgTable(
  "products",
  {
    id: uuid().primaryKey().defaultRandom(),
    sellerId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    universityId: uuid()
      .notNull()
      .references(() => universities.id),
    categoryId: uuid()
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    locationId: uuid().references(() => campusLocations.id, { onDelete: "set null" }),
    title: text().notNull(),
    slug: text().notNull(),
    description: text().notNull(),
    /** Whole naira. */
    price: integer().notNull(),
    /** How many identical pieces the seller has. Goes down as orders are paid; 0 = sold out. */
    quantity: integer().notNull().default(1),
    condition: productCondition().notNull(),
    isNegotiable: boolean().notNull().default(false),
    contactPreference: contactPreference().notNull().default("in_app"),
    /** Seller is happy to send the item with a Chowdeck rider (buyer pays delivery). */
    chowdeckDelivery: boolean().notNull().default(false),
    status: productStatus().notNull().default("draft"),
    rejectionReason: text(),
    /** How many times the listing page was opened (excluding the seller). */
    viewCount: integer().notNull().default(0),
    /** Denormalised from featured_listings for fast "sponsored first" sorting. */
    featuredUntil: timestamp({ withTimezone: true }),
    /** Full-text search: title weighted above description. Maintained by Postgres. */
    searchVector: tsvector().generatedAlwaysAs(
      (): SQL =>
        sql`setweight(to_tsvector('english', coalesce("title", '')), 'A') || setweight(to_tsvector('english', coalesce("description", '')), 'B')`
    ),
    publishedAt: timestamp({ withTimezone: true }),
    soldAt: timestamp({ withTimezone: true }),
    /** Seller deleted the listing. Kept so existing conversations still make sense. */
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("products_quantity_range", sql`${t.quantity} BETWEEN 0 AND 999`),
    check("products_price_range", sql`${t.price} > 0 AND ${t.price} <= 50000000`),
    check("products_title_length", sql`char_length(${t.title}) BETWEEN 3 AND 100`),
    check("products_description_length", sql`char_length(${t.description}) BETWEEN 10 AND 5000`),
    index().on(t.status, t.publishedAt.desc()),
    index().on(t.categoryId, t.status),
    index().on(t.sellerId, t.status),
    index().on(t.price),
    index().on(t.featuredUntil),
    index("products_search_idx").using("gin", t.searchVector),
  ]
);

export const productImages = pgTable(
  "product_images",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Cloudinary public_id (used to delete and transform the image). */
    publicId: text().notNull(),
    url: text().notNull(),
    width: integer(),
    height: integer(),
    position: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex().on(t.productId, t.position),
    check("product_images_position_range", sql`${t.position} BETWEEN 0 AND 9`),
  ]
);

export const favourites = pgTable(
  "favourites",
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    /** Price when saved — lets us tell the student "price dropped". */
    priceAtSave: integer(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] }), index().on(t.productId)]
);

/** A buyer's shopping cart: one row per listing, with how many pieces they want. */
export const cartItems = pgTable(
  "cart_items",
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid()
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    quantity: integer().notNull().default(1),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] }), check("cart_items_quantity_range", sql`${t.quantity} BETWEEN 1 AND 999`)]
);
