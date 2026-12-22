/**
 * Delivery housekeeping, called every ~15 minutes by cron-job.org (Vercel's free plan only runs
 * its own cron once a day). Send the CRON_SECRET as a header:  Authorization: Bearer <CRON_SECRET>
 *
 * Refreshes deliveries Chowdeck went quiet on, cancels orders whose seller never asked for a rider,
 * flags failed deliveries for admins, releases payments that are due, and tops up the Chowdeck wallet.
 */
import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { sweepDeliveries } from "@/features/delivery/service";

export const maxDuration = 60;

function authorised(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !given) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: NextRequest) {
  if (!authorised(request)) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  try {
    const report = await sweepDeliveries();
    return NextResponse.json({ ok: true, ...report });
  } catch (error) {
    console.error("Delivery sweep failed", error);
    return NextResponse.json({ ok: false, error: "Sweep failed" }, { status: 500 });
  }
}
