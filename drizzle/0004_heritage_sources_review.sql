CREATE TYPE "public"."review_status" AS ENUM('needs_review', 'verified');--> statement-breakpoint
ALTER TABLE "heritage_sites" ADD COLUMN "review_status" "review_status" DEFAULT 'needs_review' NOT NULL;--> statement-breakpoint
ALTER TABLE "heritage_sites" ADD COLUMN "sources" jsonb DEFAULT '[]'::jsonb NOT NULL;