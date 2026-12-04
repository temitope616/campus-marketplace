ALTER TABLE "favourites" ADD COLUMN "price_at_save" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "view_count" integer DEFAULT 0 NOT NULL;