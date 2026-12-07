CREATE TABLE "era_translations" (
	"era_id" uuid NOT NULL,
	"locale" varchar(10) NOT NULL,
	"name" text NOT NULL,
	"date_label" text,
	"description" text,
	CONSTRAINT "era_translations_era_id_locale_pk" PRIMARY KEY("era_id","locale")
);
--> statement-breakpoint
CREATE TABLE "eras" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"destination_id" uuid NOT NULL,
	"slug" varchar(120) NOT NULL,
	"start_year" integer,
	"end_year" integer,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "heritage_sites" ADD COLUMN "era_id" uuid;--> statement-breakpoint
ALTER TABLE "era_translations" ADD CONSTRAINT "era_translations_era_id_eras_id_fk" FOREIGN KEY ("era_id") REFERENCES "public"."eras"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "era_translations" ADD CONSTRAINT "era_translations_locale_locales_code_fk" FOREIGN KEY ("locale") REFERENCES "public"."locales"("code") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "eras" ADD CONSTRAINT "eras_destination_id_destinations_id_fk" FOREIGN KEY ("destination_id") REFERENCES "public"."destinations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "eras_destination_slug_key" ON "eras" USING btree ("destination_id","slug");--> statement-breakpoint
CREATE INDEX "eras_destination_id_idx" ON "eras" USING btree ("destination_id");--> statement-breakpoint
ALTER TABLE "heritage_sites" ADD CONSTRAINT "heritage_sites_era_id_eras_id_fk" FOREIGN KEY ("era_id") REFERENCES "public"."eras"("id") ON DELETE set null ON UPDATE no action;