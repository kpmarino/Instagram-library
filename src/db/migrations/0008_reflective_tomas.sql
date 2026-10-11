CREATE TABLE "color_set_swatches" (
	"set_id" uuid NOT NULL,
	"swatch_id" uuid NOT NULL,
	CONSTRAINT "color_set_swatches_set_id_swatch_id_pk" PRIMARY KEY("set_id","swatch_id")
);
--> statement-breakpoint
ALTER TABLE "color_set_swatches" ADD CONSTRAINT "color_set_swatches_set_id_color_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."color_sets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "color_set_swatches" ADD CONSTRAINT "color_set_swatches_swatch_id_color_swatches_id_fk" FOREIGN KEY ("swatch_id") REFERENCES "public"."color_swatches"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO color_set_swatches (set_id, swatch_id) SELECT color_set_id, id FROM color_swatches WHERE color_set_id IS NOT NULL ON CONFLICT DO NOTHING;
