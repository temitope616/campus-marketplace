import { pgEnum } from "drizzle-orm/pg-core";

export const studentStatus = pgEnum("student_status", ["undergraduate", "postgraduate", "alumni"]);

export const verificationStatus = pgEnum("verification_status", [
  "unverified",
  "pending",
  "verified",
  "rejected",
]);

export const verificationRequestStatus = pgEnum("verification_request_status", [
  "pending",
  "approved",
  "rejected",
]);

export const verificationDocumentType = pgEnum("verification_document_type", [
  "id_card",
  "course_form",
  "fees_receipt",
  "exam_form",
  "portal_screenshot",
]);

export const productCondition = pgEnum("product_condition", [
  "brand_new",
  "like_new",
  "fairly_used",
  "used",
]);

/**
 * draft → pending (awaiting admin) → active ⇄ paused → sold
 *                 ↘ rejected                ↘ removed (by admin)
 */
export const productStatus = pgEnum("product_status", [
  "draft",
  "pending",
  "active",
  "paused",
  "sold",
  "rejected",
  "removed",
]);

export const contactPreference = pgEnum("contact_preference", ["in_app", "in_app_and_whatsapp"]);

export const messageKind = pgEnum("message_kind", ["text", "offer", "system"]);

export const offerStatus = pgEnum("offer_status", ["pending", "accepted", "declined", "withdrawn"]);

export const notificationType = pgEnum("notification_type", [
  "message",
  "offer",
  "listing_approved",
  "listing_rejected",
  "listing_removed",
  "verification_approved",
  "verification_rejected",
  "payment_success",
  "payment_failed",
  "featured_expired",
  "report_update",
  "system",
]);

export const reportReason = pgEnum("report_reason", [
  "scam",
  "prohibited_item",
  "counterfeit",
  "wrong_category",
  "offensive",
  "harassment",
  "spam",
  "other",
]);

export const reportStatus = pgEnum("report_status", ["open", "reviewing", "resolved", "dismissed"]);

export const paymentPurpose = pgEnum("payment_purpose", ["featured_listing", "marketplace_order", "wallet_deposit"]);

/** How a platform fee is calculated: a percentage, or a fixed naira amount. */
export const feeType = pgEnum("fee_type", ["percent", "fixed"]);

/**
 * meetup: buyer and seller meet on campus.
 * chowdeck: OLD flow (the seller booked a rider themselves and was reimbursed). Kept for old orders only.
 * chowdeck_relay: CampusCycle books the Chowdeck rider through the Relay API and pays Chowdeck itself.
 */
export const deliveryMethod = pgEnum("delivery_method", ["meetup", "chowdeck", "chowdeck_relay"]);

/**
 * Chowdeck delivery lifecycle (separate from the money state on the order):
 * awaiting_seller → booking → requested → awaiting_pickup → in_transit → arrived → delivered
 * failed (rider couldn't complete it; can be re-booked) · cancelled (ended for good)
 */
export const deliveryStatus = pgEnum("delivery_status", [
  "awaiting_seller",
  "booking",
  "requested",
  "awaiting_pickup",
  "in_transit",
  "arrived",
  "delivered",
  "failed",
  "cancelled",
]);

/** Who caused a failed or cancelled delivery. Each fault is a strike against that user. */
export const deliveryFault = pgEnum("delivery_fault", ["seller", "buyer", "rider"]);

/** Automatic Paystack transfers that fund CampusCycle's Chowdeck Relay wallet. */
export const topUpStatus = pgEnum("top_up_status", ["pending", "success", "failed", "skipped"]);

export const walletEntryType = pgEnum("wallet_entry_type", [
  "deposit",
  "purchase", // buyer's money moved into escrow
  "refund", // escrow returned to buyer
  "sale", // escrow released to seller (after fees)
  "withdrawal",
  "withdrawal_reversal",
  "adjustment",
  "featured", // seller paid from wallet to promote a listing
  "delivery", // buyer paid for a Chowdeck redelivery
]);

export const withdrawalStatus = pgEnum("withdrawal_status", ["pending", "processing", "success", "failed", "rejected"]);

export const paymentStatus = pgEnum("payment_status", ["pending", "success", "failed", "abandoned"]);

export const featuredStatus = pgEnum("featured_status", ["active", "cancelled"]);

/** Escrow order lifecycle: paid (money held) → completed (released) | refunded; disputed in between. */
export const transactionStatus = pgEnum("transaction_status", [
  "initiated",
  "paid",
  "completed",
  "cancelled",
  "refunded",
  "disputed",
]);
