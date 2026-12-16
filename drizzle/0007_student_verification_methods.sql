ALTER TYPE "public"."verification_document_type" ADD VALUE 'exam_form';--> statement-breakpoint
ALTER TYPE "public"."verification_document_type" ADD VALUE 'portal_screenshot';--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "whatsapp_number" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "signup_selfie_public_id" text;--> statement-breakpoint
ALTER TABLE "student_verifications" ADD COLUMN "selfie_public_id" text;