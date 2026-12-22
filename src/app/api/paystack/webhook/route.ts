/**
 * Paystack webhook. Set this URL in Paystack → Settings → API Keys & Webhooks:
 *   https://<your-domain>/api/paystack/webhook
 * Every request is verified with the HMAC signature before anything happens,
 * and deposits are re-verified with Paystack's API (never trust the payload alone).
 */
import { NextResponse, type NextRequest } from "next/server";
import { isValidWebhookSignature } from "@/lib/paystack";
import { fulfilDeposit, settleWithdrawal } from "@/features/wallet/service";
import { settleTopUp, TOP_UP_PREFIX } from "@/features/delivery/topup";

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!isValidWebhookSignature(raw, request.headers.get("x-paystack-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let event: { event: string; data: { reference?: string; reason?: string; gateway_response?: string } };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Bad payload" }, { status: 400 });
  }

  const reference = event.data?.reference;
  try {
    if (event.event === "charge.success" && reference) {
      await fulfilDeposit(reference);
    } else if (event.event === "transfer.success" && reference) {
      // Transfers are either user withdrawals or our own Chowdeck wallet top-ups.
      if (reference.startsWith(TOP_UP_PREFIX)) await settleTopUp(reference, "success");
      else await settleWithdrawal(reference, "success");
    } else if ((event.event === "transfer.failed" || event.event === "transfer.reversed") && reference) {
      const why = event.data.reason || event.data.gateway_response || "Transfer failed";
      if (reference.startsWith(TOP_UP_PREFIX)) await settleTopUp(reference, "failed", why);
      else await settleWithdrawal(reference, "failed", why);
    }
  } catch (error) {
    console.error("Paystack webhook error", event.event, reference, error);
    // 500 makes Paystack retry later; our handlers are idempotent so retries are safe.
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
