ALTER TABLE "color_sets" ADD COLUMN "favorite" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "color_sets" ADD COLUMN "pinned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD COLUMN "favorite" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD COLUMN "pinned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD COLUMN "workflow" text DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD COLUMN "notes" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD COLUMN "hashtags" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD COLUMN "alt_text" text;--> statement-breakpoint
ALTER TABLE "color_swatches" ADD COLUMN "deleted_at" timestamp with time zone;