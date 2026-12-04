CREATE TYPE "public"."delivery_method" AS ENUM('meetup', 'chowdeck');--> statement-breakpoint
CREATE TYPE "public"."fee_type" AS ENUM('percent', 'fixed');--> statement-breakpoint
CREATE TYPE "public"."wallet_entry_type" AS ENUM('deposit', 'purchase', 'refund', 'sale', 'withdrawal', 'withdrawal_reversal', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."withdrawal_status" AS ENUM('pending', 'processing', 'success', 'failed', 'rejected');--> statement-breakpoint
ALTER TYPE "public"."payment_purpose" ADD VALUE 'wallet_deposit';--> statement-breakpoint
ALTER TYPE "public"."transaction_status" ADD VALUE 'disputed';--> statement-breakpoint
CREATE TABLE "wallet_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"type" "wallet_entry_type" NOT NULL,
	"amount_kobo" integer NOT NULL,
	"balance_after_kobo" integer NOT NULL,
	"description" text NOT NULL,
	"transaction_id" uuid,
	"payment_id" uuid,
	"withdrawal_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wallets" (
	"user_id" text PRIMARY KEY NOT NULL,
	"balance_kobo" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wallets_non_negative" CHECK ("wallets"."balance_kobo" >= 0)
);
--> statement-breakpoint
CREATE TABLE "withdrawals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"amount_kobo" integer NOT NULL,
	"bank_name" text NOT NULL,
	"account_number" text NOT NULL,
	"account_name" text NOT NULL,
	"recipient_code" text NOT NULL,
	"reference" text NOT NULL,
	"transfer_code" text,
	"status" "withdrawal_status" DEFAULT 'pending' NOT NULL,
	"failure_reason" text,
	"reviewed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "withdrawals_reference_unique" UNIQUE("reference"),
	CONSTRAINT "withdrawals_amount_positive" CHECK ("withdrawals"."amount_kobo" > 0)
);
--> statement-breakpoint
ALTER TABLE "platform_settings" ALTER COLUMN "marketplace_payments_enabled" SET DEFAULT true;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "payout_bank_code" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "payout_bank_name" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "payout_account_number" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "payout_account_name" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "payout_recipient_code" text;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "commission_type" "fee_type" DEFAULT 'percent' NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "commission_fixed_kobo" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "delivery_base_fee_kobo" integer DEFAULT 150000 NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "delivery_earning_type" "fee_type" DEFAULT 'fixed' NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "delivery_earning_rate" numeric(5, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "delivery_earning_fixed_kobo" integer DEFAULT 20000 NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "auto_release_days" integer DEFAULT 7 NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "withdrawals_require_approval" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN "min_withdrawal_kobo" integer DEFAULT 100000 NOT NULL;--> statement-breakpoint
ALTER TABLE "commissions" ADD COLUMN "delivery_earning_kobo" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "item_amount_kobo" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "delivery_method" "delivery_method" DEFAULT 'meetup' NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "delivery_base_kobo" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "delivery_earning_kobo" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "commission_kobo" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "seller_payout_kobo" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "delivery_address" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "delivery_phone" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "seller_marked_delivered_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "auto_release_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "dispute_reason" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "dispute_opened_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "resolution_note" text;--> statement-breakpoint
ALTER TABLE "wallet_entries" ADD CONSTRAINT "wallet_entries_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_entries" ADD CONSTRAINT "wallet_entries_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_entries" ADD CONSTRAINT "wallet_entries_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_entries" ADD CONSTRAINT "wallet_entries_withdrawal_id_withdrawals_id_fk" FOREIGN KEY ("withdrawal_id") REFERENCES "public"."withdrawals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawals" ADD CONSTRAINT "withdrawals_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "wallet_entries_user_id_created_at_index" ON "wallet_entries" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "withdrawals_status_created_at_index" ON "withdrawals" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "withdrawals_user_id_index" ON "withdrawals" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "transactions_buyer_id_created_at_index" ON "transactions" USING btree ("buyer_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "transactions_seller_id_created_at_index" ON "transactions" USING btree ("seller_id","created_at" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_delivery_rate" CHECK ("platform_settings"."delivery_earning_rate" >= 0 AND "platform_settings"."delivery_earning_rate" <= 100);--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_fees_non_negative" CHECK ("platform_settings"."commission_fixed_kobo" >= 0 AND "platform_settings"."delivery_base_fee_kobo" >= 0 AND "platform_settings"."delivery_earning_fixed_kobo" >= 0);--> statement-breakpoint
ALTER TABLE "platform_settings" ADD CONSTRAINT "platform_settings_auto_release" CHECK ("platform_settings"."auto_release_days" BETWEEN 1 AND 30);--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_amounts_balance" CHECK ("transactions"."amount_kobo" = "transactions"."item_amount_kobo" + "transactions"."delivery_base_kobo" + "transactions"."delivery_earning_kobo");--> statement-breakpoint
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_payout_balance" CHECK ("transactions"."seller_payout_kobo" = "transactions"."item_amount_kobo" - "transactions"."commission_kobo" + "transactions"."delivery_base_kobo");--> statement-breakpoint
UPDATE "platform_settings" SET "marketplace_payments_enabled" = true WHERE "id" = 1;