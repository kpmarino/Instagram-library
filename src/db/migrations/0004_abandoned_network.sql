CREATE TABLE "ai_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"task" text NOT NULL,
	"status" text NOT NULL,
	"reserved_micro_usd" bigint NOT NULL,
	"actual_micro_usd" bigint,
	"input_tokens" integer,
	"output_tokens" integer,
	"prompt" text NOT NULL,
	"response" text,
	"actor" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_cost_nonnegative" CHECK ("ai_requests"."reserved_micro_usd">=0 AND ("ai_requests"."actual_micro_usd" IS NULL OR "ai_requests"."actual_micro_usd">=0)),
	CONSTRAINT "ai_status_valid" CHECK ("ai_requests"."status" IN ('reserved','completed','failed'))
);
--> statement-breakpoint
CREATE TABLE "app_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"preferences" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ai" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "settings_singleton" CHECK ("app_settings"."id"=1)
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"actor" text,
	"detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "color_swatches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand" text DEFAULT '' NOT NULL,
	"name" text NOT NULL,
	"hex" text NOT NULL,
	"product_url" text,
	"source" text DEFAULT 'user' NOT NULL,
	"original_value" text NOT NULL,
	"image_item_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "swatch_hex_valid" CHECK ("color_swatches"."hex" ~ '^#[A-F0-9]{6}$')
);
--> statement-breakpoint
ALTER TABLE "archived_assets" ADD COLUMN "alt_text" text;--> statement-breakpoint
ALTER TABLE "archived_assets" ADD COLUMN "workflow" text DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE "collections" ADD COLUMN "favorite" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "saved_items" ADD COLUMN "favorite" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "saved_items" ADD COLUMN "pinned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "saved_items" ADD COLUMN "workflow" text DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE "saved_items" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "saved_items" ADD COLUMN "manual_hashtags" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "saved_items" ADD COLUMN "alt_text" text;--> statement-breakpoint
ALTER TABLE "saved_items" ADD COLUMN "metadata_overrides" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD CONSTRAINT "color_swatches_image_item_id_saved_items_id_fk" FOREIGN KEY ("image_item_id") REFERENCES "public"."saved_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "swatch_identity" ON "color_swatches" USING btree ("brand","name","hex");--> statement-breakpoint
ALTER TABLE "archived_assets" ADD CONSTRAINT "asset_workflow_valid" CHECK ("archived_assets"."workflow" IN ('new','done','used'));--> statement-breakpoint
ALTER TABLE "saved_items" ADD CONSTRAINT "item_workflow_valid" CHECK ("saved_items"."workflow" IN ('new','done','used'));