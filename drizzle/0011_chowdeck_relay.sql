CREATE TYPE "public"."delivery_fault" AS ENUM('seller', 'buyer', 'rider');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('awaiting_seller', 'booking', 'requested', 'awaiting_pickup', 'in_transit', 'arrived', 'delivered', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."top_up_status" AS ENUM('pending', 'success', 'failed', 'skipped');--> statement-breakpoint
ALTER TYPE "public"."delivery_method" ADD VALUE 'chowdeck_relay';--> statement-breakpoint
ALTER TYPE "public"."wallet_entry_type" ADD VALUE 'delivery';--> statement-breakpoint
CREATE TABLE "chowdeck_top_ups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"amount_kobo" integer NOT NULL,
	"balance_before_kobo" integer NOT NULL,
	"reference" text NOT NULL,
	"transfer_code" text,
	"status" "top_up_status" DEFAULT 'pending' NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chowdeck_top_ups_reference_unique" UNIQUE("reference"),
	CONSTRAINT "chowdeck_top_ups_amount_positive" CHECK ("chowdeck_top_ups"."amount_kobo" > 0)
);
--> statement-breakpoint
CREATE TABLE "deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"buyer_id" text,
	"seller_id" text,
	"status" "delivery_status" DEFAULT 'awaiting_seller' NOT NULL,
	"attempt" integer DEFAULT 0 NOT NULL,
	"reference" text,
	"chowdeck_id" text,
	"tracking_url" text,
	"pin" integer,
	"pickup_area" text,
	"pickup_directions" text,
	"pickup_lat" double precision,
	"pickup_lng" double precision,
	"pickup_phone" text,
	"dropoff_area" text NOT NULL,
	"dropoff_directions" text,
	"dropoff_lat" double precision,
	"dropoff_lng" double precision,
	"dropoff_phone" text NOT NULL,
	"item_type" text DEFAULT 'parcel' NOT NULL,
	"item_value_kobo" integer NOT NULL,
	"charged_kobo" integer NOT NULL,
	"checkout_fee_id" text,
	"quoted_at" timestamp with time zone,
	"fee_id" text,
	"cost_kobo" integer DEFAULT 0 NOT NULL,
	"refunded_kobo" integer DEFAULT 0 NOT NULL,
	"seller_penalty_kobo" integer DEFAULT 0 NOT NULL,
	"buyer_paid_kobo" integer DEFAULT 0 NOT NULL,
	"chowdeck_status" text,
	"status_note" text,
	"fault" "delivery_fault",
	"fault_note" text,
	"fault_at" timestamp with time zone,
	"requested_at" timestamp with time zone,
	"picked_up_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"last_synced_at" timestamp with time zone,
	"admin_alerted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deliveries_reference_unique" UNIQUE("reference"),
	CONSTRAINT "deliveries_money_non_negative" CHECK ("deliveries"."charged_kobo" >= 0 AND "deliveries"."cost_kobo" >= 0 AND "deliveries"."refunded_kobo" >= 0 AND "deliveries"."seller_penalty_kobo" >= 0 AND "deliveries"."buyer_paid_kobo" >= 0),
	CONSTRAINT "deliveries_pin_range" CHECK ("deliveries"."pin" IS NULL OR "deliveries"."pin" BETWEEN 1000 AND 9999)
);
--> statement-breakpoint
CREATE TABLE "delivery_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_id" uuid,
	"source" text DEFAULT 'webhook' NOT NULL,
	"category" text,
	"reference" text,
	"status" text,
	"dedupe_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"processed_at" timestamp with time zone,
	"error" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "delivery_events_dedupeKey_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
ALTER TABLE "transactions" DROP CONSTRAINT "transactions_payout_balance";--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "delivery_area" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "address_lat" double precision;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "address_lng" double precision;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "chowdeck_auto_top_up" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "chowdeck_top_up_threshold_kobo" integer DEFAULT 1000000 NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "chowdeck_top_up_amount_kobo" integer DEFAULT 2000000 NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "chowdeck_recipient_code" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "penalty_kobo" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "delivery_id" uuid;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_buyer_id_user_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_seller_id_user_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_delivery_id_deliveries_id_fk" FOREIGN KEY ("delivery_id") REFERENCES "public"."deliveries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chowdeck_top_ups_created_at_index" ON "chowdeck_top_ups" USING btree ("created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "deliveries_status_updated_at_index" ON "deliveries" USING btree ("status","updated_at");--> statement-breakpoint
CREATE INDEX "deliveries_seller_id_fault_at_index" ON "deliveries" USING btree ("seller_id","fault_at");--> statement-breakpoint
CREATE INDEX "deliveries_buyer_id_fault_at_index" ON "deliveries" USING btree ("buyer_id","fault_at");--> statement-breakpoint
CREATE INDEX "deliveries_chowdeck_id_index" ON "deliveries" USING btree ("chowdeck_id");--> statement-breakpoint
CREATE INDEX "delivery_events_delivery_id_received_at_index" ON "delivery_events" USING btree ("delivery_id","received_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "delivery_events_received_at_index" ON "delivery_events" USING btree ("received_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_delivery_id_deliveries_id_fk" FOREIGN KEY ("delivery_id") REFERENCES "public"."deliveries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_delivery_id_index" ON "transactions" USING btree ("delivery_id");--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_top_up" CHECK ("platform_settings"."chowdeck_top_up_threshold_kobo" >= 0 AND "platform_settings"."chowdeck_top_up_amount_kobo" >= 10000);--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_penalty_non_negative" CHECK ("transactions"."penalty_kobo" >= 0);--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_payout_balance" CHECK ("transactions"."seller_payout_kobo" = "transactions"."item_amount_kobo" - "transactions"."commission_kobo" - "transactions"."penalty_kobo" + CASE WHEN "transactions"."delivery_method" = 'chowdeck' THEN "transactions"."delivery_base_kobo" ELSE 0 END);