import "server-only";
import { asc, count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { cartItems, productImages, products, user } from "@/db/schema";

export type CartRow = {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  stock: number;
  status: string;
  deleted: boolean;
  sellerId: string;
  sellerName: string;
  image: string | null;
};

export async function getCart(userId: string): Promise<CartRow[]> {
  return db
    .select({
      productId: cartItems.productId,
      title: products.title,
      price: products.price,
      quantity: cartItems.quantity,
      stock: products.quantity,
      status: products.status,
      deleted: sql<boolean>`${products.deletedAt} IS NOT NULL`,
      sellerId: products.sellerId,
      sellerName: user.name,
      image: sql<string | null>`(SELECT ${productImages.publicId} FROM ${productImages} WHERE ${productImages.productId} = ${products.id} ORDER BY ${productImages.position} LIMIT 1)`,
    })
    .from(cartItems)
    .innerJoin(products, eq(products.id, cartItems.productId))
    .innerJoin(user, eq(user.id, products.sellerId))
    .where(eq(cartItems.userId, userId))
    .orderBy(asc(cartItems.createdAt));
}

export async function getCartCount(userId: string): Promise<number> {
  const [row] = await db.select({ n: count() }).from(cartItems).where(eq(cartItems.userId, userId));
  return row?.n ?? 0;
}
