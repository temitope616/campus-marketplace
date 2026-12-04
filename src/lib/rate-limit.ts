import "server-only";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { appRateLimits } from "@/db/schema";

/**
 * Fixed-window rate limiter stored in Postgres (works across serverless instances).
 * Returns true if the action is allowed, false if the limit is exceeded.
 *
 * Example: await consumeRateLimit(`login:${ip}:${email}`, 10, 15 * 60)
 */
export async function consumeRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const windowMs = windowSeconds * 1000;
  const windowStart = new Date(Math.floor(Date.now() / windowMs) * windowMs);

  const [row] = await db
    .insert(appRateLimits)
    .values({ key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [appRateLimits.key, appRateLimits.windowStart],
      set: { count: sql`${appRateLimits.count} + 1` },
    })
    .returning({ count: appRateLimits.count });

  // Opportunistic cleanup of old windows (about 1% of calls).
  if (Math.random() < 0.01) {
    await db.execute(sql`DELETE FROM app_rate_limits WHERE window_start < now() - interval '1 day'`);
  }

  return row.count <= limit;
}

/** Best-effort client IP (Vercel sets x-forwarded-for). */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
