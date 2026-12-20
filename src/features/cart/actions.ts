"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cartItems, products } from "@/db/schema";
import { guardAction } from "@/lib/session";

type Result = { ok: true; message: string; count: number } | { ok: false; error: string; needsLogin?: boolean };

const MAX_CART_LINES = 30;
const qty = z.coerce.number().int().min(1).max(999);

async function cartCount(userId: string) {
  const [row] = await db.select({ n: count() }).from(cartItems).where(eq(cartItems.userId, userId));
  return row?.n ?? 0;
}

/** Add a listing to the cart (or add more pieces if it's already there), capped at what's in stock. */
export async function addToCartAction(productId: string, quantity = 1): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: "Log in to add items to your cart.", needsLogin: true };
  const me = guard.user;
  const q = qty.safeParse(quantity);
  if (!z.uuid().safeParse(productId).success || !q.success) return { ok: false, error: "Invalid item." };

  const [product] = await db
    .select({ sellerId: products.sellerId, status: products.status, stock: products.quantity })
    .from(products)
    .where(and(eq(products.id, productId), isNull(products.deletedAt)));
  if (!product || product.status !== "active" || product.stock < 1) return { ok: false, error: "This item is no longer available." };
  if (product.sellerId === me.id) return { ok: false, error: "You can't add your own listing to your cart." };

  const [existing] = await db.select({ quantity: cartItems.quantity }).from(cartItems).where(and(eq(cartItems.userId, me.id), eq(cartItems.productId, productId)));
  if (!existing && (await cartCount(me.id)) >= MAX_CART_LINES) return { ok: false, error: `Your cart can hold up to ${MAX_CART_LINES} different items.` };
  const want = Math.min((existing?.quantity ?? 0) + q.data, product.stock);

  await db
    .insert(cartItems)
    .values({ userId: me.id, productId, quantity: want })
    .onConflictDoUpdate({ target: [cartItems.userId, cartItems.productId], set: { quantity: want } });
  revalidatePath("/cart");
  const capped = (existing?.quantity ?? 0) + q.data > product.stock;
  return { ok: true, count: await cartCount(me.id), message: capped ? `Added. Only ${product.stock} available, so your cart has ${want}.` : "Added to your cart." };
}

export async function updateCartQuantityAction(productId: string, quantity: number): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error, needsLogin: true };
  const q = qty.safeParse(quantity);
  if (!q.success) return { ok: false, error: "Choose between 1 and 999." };
  const [product] = await db.select({ stock: products.quantity }).from(products).where(eq(products.id, productId));
  if (!product) return { ok: false, error: "Item not found." };
  if (q.data > product.stock) return { ok: false, error: `Only ${product.stock} available.` };
  await db.update(cartItems).set({ quantity: q.data }).where(and(eq(cartItems.userId, guard.user.id), eq(cartItems.productId, productId)));
  revalidatePath("/cart");
  return { ok: true, message: "Updated.", count: await cartCount(guard.user.id) };
}

export async function removeFromCartAction(productId: string): Promise<Result> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: guard.error, needsLogin: true };
  await db.delete(cartItems).where(and(eq(cartItems.userId, guard.user.id), eq(cartItems.productId, productId)));
  revalidatePath("/cart");
  return { ok: true, message: "Removed from your cart.", count: await cartCount(guard.user.id) };
}
