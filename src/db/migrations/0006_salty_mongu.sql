CREATE TABLE "color_analyses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asset_id" uuid NOT NULL,
	"method" text DEFAULT 'local-kmeans' NOT NULL,
	"region" jsonb NOT NULL,
	"palette" jsonb NOT NULL,
	"matches" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "color_analyses" ADD CONSTRAINT "color_analyses_asset_id_archived_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."archived_assets"("id") ON DELETE cascade ON UPDATE no action;