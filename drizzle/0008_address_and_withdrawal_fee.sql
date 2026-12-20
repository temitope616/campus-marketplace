ALTER TABLE "profiles" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "withdrawals" ADD COLUMN "fee_kobo" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "campus_locations" SET "is_active" = false WHERE "name" IN ('Epe campus', 'Ikeja campus (LASUCOM)');--> statement-breakpoint
UPDATE "campus_locations" SET "name" = 'Other spot around Ojo campus' WHERE "name" = 'Other (describe in listing)';
