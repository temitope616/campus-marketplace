/**
 * Chowdeck Relay API client (server only). Amounts are in kobo.
 * Docs: https://chowdeck-api.readme.io/ (Relay). The secret key never leaves the server.
 *
 * Checked against the live API (Dec 2026): the working host is https://api.chowdeck.com
 * (the docs also mention api.relay.chowdeck.com, which doesn't resolve). sk_test_ keys work there.
 */
import "server-only";
import { chowdeckAddressString, isValidChowdeckSignature } from "./delivery-rules";

const BASE = (process.env.CHOWDECK_API_BASE || "https://api.chowdeck.com").replace(/\/$/, "");

export function isChowdeckConfigured(): boolean {
  return Boolean(process.env.CHOWDECK_API_KEY);
}

/** True while running on Chowdeck TEST keys (sk_test_…). */
export function isChowdeckTestMode(): boolean {
  return (process.env.CHOWDECK_API_KEY ?? "").startsWith("sk_test_");
}

export class ChowdeckError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

type Envelope<T> = { status?: string; message?: string; data?: T };

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = process.env.CHOWDECK_API_KEY;
  if (!key) throw new ChowdeckError("Chowdeck is not configured (CHOWDECK_API_KEY missing).", 0);
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "application/json", ...init.headers },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    throw new ChowdeckError(`Couldn't reach Chowdeck: ${error instanceof Error ? error.message : "network error"}`, 0);
  }
  // Errors sometimes come back as text/plain containing JSON, so parse the text ourselves.
  const text = await res.text();
  let json: Envelope<T> | null = null;
  try {
    json = JSON.parse(text) as Envelope<T>;
  } catch {
    json = null;
  }
  if (!res.ok || json?.status !== "success" || json.data === undefined) {
    throw new ChowdeckError(json?.message || `Chowdeck request failed (${res.status})`, res.status);
  }
  return json.data;
}

/** A place: coordinates when we have them (most reliable), otherwise a street/area Chowdeck can geocode. */
export type Place = { area: string; lat?: number | null; lng?: number | null };

function placeFields(prefix: "source" | "destination", p: Place) {
  return p.lat != null && p.lng != null
    ? { [`${prefix}_address`]: { latitude: p.lat, longitude: p.lng } }
    : { [`${prefix}_address_string`]: chowdeckAddressString(p.area) };
}

/** Rider hours Chowdeck sends with each quote, e.g. { default: { opening: "0800", closing: "2100" } } (Lagos time). */
export type DeliveryHours = Record<string, { opening?: string; closing?: string; is_open?: boolean } | undefined>;

export type DeliveryFee = { id: number | string; total_amount: number; delivery_amount?: number; service_amount?: number; safety_fee?: number; available_delivery_hours?: DeliveryHours };

export async function getDeliveryFee(input: { pickup: Place; dropoff: Place; itemValueKobo?: number }): Promise<DeliveryFee> {
  return call("/relay/delivery/fee", {
    method: "POST",
    body: JSON.stringify({
      ...placeFields("source", input.pickup),
      ...placeFields("destination", input.dropoff),
      ...(input.itemValueKobo ? { estimated_order_amount: input.itemValueKobo } : {}),
    }),
  });
}

export type Contact = { name: string; phone: string };

export type CreatedDelivery = {
  id?: number | string;
  reference?: string;
  delivery_price?: number;
  status?: string;
  tracking_url?: string;
  delivery_pin?: number;
  made_payment?: boolean;
};

export async function createDelivery(input: {
  feeId: number | string;
  reference: string;
  itemType: string;
  source: Contact;
  destination: Contact;
  pin: number;
  itemValueKobo?: number;
  deliveryNote?: string;
  packageNote?: string;
}): Promise<CreatedDelivery> {
  return call("/relay/delivery", {
    method: "POST",
    body: JSON.stringify({
      fee_id: Number(input.feeId),
      reference: input.reference,
      item_type: input.itemType,
      user_action: "sending",
      source_contact: { name: input.source.name, phone: input.source.phone, country_code: "NG" },
      destination_contact: { name: input.destination.name, phone: input.destination.phone, country_code: "NG" },
      delivery_pin: input.pin,
      notification_channels: ["sms", "whatsapp"],
      ...(input.itemValueKobo ? { estimated_order_amount: input.itemValueKobo } : {}),
      ...(input.deliveryNote ? { customer_delivery_note: input.deliveryNote.slice(0, 500) } : {}),
      ...(input.packageNote ? { customer_vendor_note: input.packageNote.slice(0, 500) } : {}),
    }),
  });
}

export type RelayDelivery = {
  id?: number | string;
  reference?: string;
  status?: string;
  delivery_price?: number;
  tracking_url?: string;
  timeline?: { action?: string; description?: string; created_at?: string }[];
};

export async function getDelivery(reference: string): Promise<RelayDelivery> {
  return call(`/relay/delivery/${encodeURIComponent(reference)}`);
}

export async function cancelDelivery(reference: string, reason: string): Promise<{ status?: string; refund_amount?: number }> {
  const data = await call<{ status?: string; refund_amount?: number } | null>(`/relay/delivery/${encodeURIComponent(reference)}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
  return data ?? {};
}

/** Fee to re-attempt a failed delivery (the rider already has the package). Docs disagree on `id` vs `fee_id`. */
export async function getRedeliveryFee(reference: string): Promise<{ feeId: number | string; amountKobo: number }> {
  const d = await call<{ id?: number | string; fee_id?: number | string; amount: number }>("/relay/redelivery/fee", { method: "POST", body: JSON.stringify({ reference }) });
  return { feeId: d.fee_id ?? d.id ?? "", amountKobo: d.amount };
}

export async function requestRedelivery(reference: string, feeId: number | string): Promise<{ redelivery_amount?: number }> {
  return call("/relay/redelivery", { method: "POST", body: JSON.stringify({ reference, fee_id: Number(feeId) }) });
}

export async function getWalletBalance(): Promise<number> {
  const d = await call<{ balance: number }>("/relay/wallet/balance");
  return d.balance;
}

export type VirtualAccount = { account_name: string; account_number: string; bank_name: string; bank_code: string };

export async function getVirtualAccount(): Promise<VirtualAccount> {
  return call("/relay/wallet/virtual-account");
}

export type WalletHistoryEntry = { id: number | string; reference?: string; category?: string; reason?: string; difference: number; balance: number; created_at: string };

/** Wallet charges and refunds over the last `days` days. */
export async function getWalletHistory(days: number): Promise<WalletHistoryEntry[]> {
  const qs = new URLSearchParams({ start_date: new Date(Date.now() - days * 86_400_000).toISOString() });
  const d = await call<{ history: WalletHistoryEntry[] }>(`/relay/wallet/history${qs.size ? `?${qs}` : ""}`);
  return d.history ?? [];
}

/**
 * Verify a webhook. Chowdeck doesn't document where the webhook secret comes from, so
 * CHOWDECK_WEBHOOK_SECRET is used when set, otherwise the API key (Paystack-style).
 */
export function isValidWebhook(rawBody: string, signature: string | null): boolean {
  return isValidChowdeckSignature(rawBody, signature, process.env.CHOWDECK_WEBHOOK_SECRET || process.env.CHOWDECK_API_KEY);
}
