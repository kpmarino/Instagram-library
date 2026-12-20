CREATE TABLE "color_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"brand" text DEFAULT '' NOT NULL,
	"source_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "color_sets_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "owner_name" text DEFAULT 'Owner' NOT NULL;--> statement-breakpoint
ALTER TABLE "capture_queue" ADD COLUMN "owner_name" text DEFAULT 'Owner' NOT NULL;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD COLUMN "color_set_id" uuid;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD CONSTRAINT "color_swatches_color_set_id_color_sets_id_fk" FOREIGN KEY ("color_set_id") REFERENCES "public"."color_sets"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
INSERT INTO color_sets (name, brand) SELECT DISTINCT CASE WHEN brand = '' THEN 'Unbranded' ELSE brand END, brand FROM color_swatches ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE color_swatches SET color_set_id = color_sets.id FROM color_sets WHERE color_sets.brand = color_swatches.brand;
