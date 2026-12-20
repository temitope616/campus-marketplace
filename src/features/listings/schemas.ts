import { z } from "zod";
import { conditions, MAX_PRICE } from "@/lib/listing-constants";

/** "₦150,000" / "150k" / "150000" → 150000 */
export function parseNairaInput(raw: string): number | null {
  const s = raw.trim().toLowerCase().replace(/[₦,\s]/g, "");
  const match = /^(\d+(?:\.\d+)?)(k|m)?$/.exec(s);
  if (!match) return null;
  const value = Number(match[1]) * (match[2] === "k" ? 1_000 : match[2] === "m" ? 1_000_000 : 1);
  return Number.isFinite(value) ? Math.round(value) : null;
}

export const listingSchema = z.object({
  title: z.string().trim().min(5, "Give it a clear title (at least 5 characters)").max(100, "Keep the title under 100 characters"),
  description: z
    .string()
    .trim()
    .min(20, "Describe the item in a bit more detail (at least 20 characters)")
    .max(5000, "Description is too long"),
  price: z
    .string()
    .transform((v, ctx) => {
      const n = parseNairaInput(v);
      if (n === null) {
        ctx.addIssue({ code: "custom", message: "Enter a price in naira, e.g. 25000" });
        return z.NEVER;
      }
      if (n < 100) {
        ctx.addIssue({ code: "custom", message: "Price must be at least ₦100" });
        return z.NEVER;
      }
      if (n > MAX_PRICE) {
        ctx.addIssue({ code: "custom", message: "That price is too high" });
        return z.NEVER;
      }
      return n;
    }),
  quantity: z.coerce
    .number("Enter how many pieces you have")
    .int("Use a whole number")
    .min(1, "You need at least 1 piece to sell")
    .max(999, "Maximum 999 pieces per listing"),
  categoryId: z.uuid("Choose a category"),
  condition: z.enum(conditions, "Choose the condition"),
  locationId: z.union([z.literal("").transform(() => null), z.uuid()]),
  isNegotiable: z.literal("on").optional(),
  contactPreference: z.enum(["in_app", "in_app_and_whatsapp"]).default("in_app"),
  chowdeckDelivery: z.literal("on").optional(),
  images: z
    .string()
    .transform((v, ctx) => {
      try {
        const arr = JSON.parse(v);
        if (Array.isArray(arr) && arr.every((x) => typeof x === "string")) return arr as string[];
      } catch {
        /* fall through */
      }
      ctx.addIssue({ code: "custom", message: "Upload at least one photo" });
      return z.NEVER;
    })
    .pipe(z.array(z.string().min(1)).min(1, "Add at least one photo").max(10, "Too many photos")),
  intent: z.enum(["draft", "submit"]).default("submit"),
});

export type ListingInput = z.infer<typeof listingSchema>;

export const reportSchema = z.object({
  productId: z.uuid(),
  reason: z.enum(["scam", "prohibited_item", "counterfeit", "wrong_category", "offensive", "spam", "other"], "Choose a reason"),
  details: z.string().trim().max(1000, "Keep it under 1000 characters").optional().default(""),
});
