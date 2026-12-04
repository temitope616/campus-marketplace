"use server";

import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { products, profiles } from "@/db/schema";
import { consumeRateLimit } from "@/lib/rate-limit";
import { guardAction } from "@/lib/session";

/**
 * Returns a WhatsApp link to the seller ONLY for signed-in, email-confirmed users,
 * and only when the seller enabled WhatsApp on their profile and this listing.
 * The phone number is never placed in the page HTML.
 */
export async function getWhatsappLinkAction(productId: string): Promise<{ ok: true; url: string } | { ok: false; error: string; needsLogin?: boolean }> {
  const guard = await guardAction("user");
  if (!guard.ok) return { ok: false, error: "Log in to contact sellers.", needsLogin: true };
  if (!guard.user.emailVerified) return { ok: false, error: "Confirm your email to contact sellers." };

  const [row] = await db
    .select({
      title: products.title,
      sellerId: products.sellerId,
      status: products.status,
      pref: products.contactPreference,
      phone: profiles.phone,
      enabled: profiles.whatsappEnabled,
    })
    .from(products)
    .innerJoin(profiles, eq(profiles.userId, products.sellerId))
    .where(and(eq(products.id, productId), isNull(products.deletedAt)));

  if (!row || row.status !== "active") return { ok: false, error: "This listing isn't available." };
  if (row.sellerId === guard.user.id) return { ok: false, error: "This is your own listing." };
  if (!row.enabled || row.pref !== "in_app_and_whatsapp" || !row.phone) {
    return { ok: false, error: "This seller prefers to chat on CampusCycle." };
  }
  if (!(await consumeRateLimit(`whatsapp:${guard.user.id}`, 30, 60 * 60))) {
    return { ok: false, error: "Too many requests. Try again later." };
  }

  const text = `Hi! I saw your "${row.title}" on CampusCycle. Is it still available?`;
  return { ok: true, url: `https://wa.me/${row.phone.replace(/^\+/, "")}?text=${encodeURIComponent(text)}` };
}
