/**
 * Chowdeck webhook. Set this URL in Chowdeck → Settings → Developers:
 *   https://<your-domain>/api/chowdeck/webhook
 * Every request is verified (HMAC-SHA256 of the raw body) before anything is stored; fakes get 401
 * and are only logged. Valid events are stored raw (deduplicated), we answer 200 straight away,
 * and the delivery is updated after the response. If that fails, the cron sync catches it up.
 */
import { after, NextResponse, type NextRequest } from "next/server";
import { isValidWebhook } from "@/lib/chowdeck";
import { processWebhookEvent, storeWebhookEvent } from "@/features/delivery/service";

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!isValidWebhook(raw, request.headers.get("x-chowdeck-signature"))) {
    console.warn("Chowdeck webhook rejected: bad signature", { length: raw.length, hasSignature: request.headers.has("x-chowdeck-signature") });
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }

  try {
    const eventId = await storeWebhookEvent(body);
    if (eventId) after(() => processWebhookEvent(eventId));
  } catch (error) {
    console.error("Chowdeck webhook could not be stored", error);
    // 500 makes Chowdeck retry later; storing is idempotent so retries are safe.
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
