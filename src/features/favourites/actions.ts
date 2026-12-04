"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { favourites } from "@/db/schema";
import { getCurrentUser } from "@/lib/session";

/** Lets the browser know which listings the signed-in user has saved (one small request per visit). */
export async function getMyFavouriteIdsAction(): Promise<{ loggedIn: boolean; ids: string[] }> {
  const user = await getCurrentUser();
  if (!user) return { loggedIn: false, ids: [] };
  const rows = await db.select({ productId: favourites.productId }).from(favourites).where(eq(favourites.userId, user.id));
  return { loggedIn: true, ids: rows.map((r) => r.productId) };
}
