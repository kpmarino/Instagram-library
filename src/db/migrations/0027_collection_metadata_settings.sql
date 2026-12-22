CREATE TABLE "collection_palettes" (
	"collection_id" uuid NOT NULL,
	"palette_id" uuid NOT NULL,
	CONSTRAINT "collection_palettes_collection_id_palette_id_pk" PRIMARY KEY("collection_id","palette_id")
);
--> statement-breakpoint
CREATE TABLE "metadata_properties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection_id" uuid,
	"key" text NOT NULL,
	"type" text NOT NULL,
	CONSTRAINT "metadata_property_type_valid" CHECK ("metadata_properties"."type" IN ('string','integer','number','boolean'))
);
--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "metadata_default_type" text DEFAULT 'string' NOT NULL;--> statement-breakpoint
ALTER TABLE "collections" ADD COLUMN "types" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "collections" ADD COLUMN "hashtags" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "collections" ADD COLUMN "metadata_default_type" text;--> statement-breakpoint
ALTER TABLE "collection_palettes" ADD CONSTRAINT "collection_palettes_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_palettes" ADD CONSTRAINT "collection_palettes_palette_id_color_sets_id_fk" FOREIGN KEY ("palette_id") REFERENCES "public"."color_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "metadata_properties" ADD CONSTRAINT "metadata_properties_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "metadata_global_key_unique" ON "metadata_properties" USING btree ("key") WHERE "metadata_properties"."collection_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "metadata_collection_key_unique" ON "metadata_properties" USING btree ("collection_id","key");