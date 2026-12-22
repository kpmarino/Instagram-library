CREATE TABLE "collection_type_memberships" (
	"collection_id" uuid NOT NULL,
	"collection_type_id" uuid NOT NULL,
	CONSTRAINT "collection_type_memberships_collection_id_collection_type_id_pk" PRIMARY KEY("collection_id","collection_type_id")
);
--> statement-breakpoint
CREATE TABLE "collection_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
DROP INDEX "metadata_global_key_unique";--> statement-breakpoint
ALTER TABLE "metadata_properties" ADD COLUMN "collection_type_id" uuid;--> statement-breakpoint
ALTER TABLE "collection_type_memberships" ADD CONSTRAINT "collection_type_memberships_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_type_memberships" ADD CONSTRAINT "collection_type_memberships_collection_type_id_collection_types_id_fk" FOREIGN KEY ("collection_type_id") REFERENCES "public"."collection_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "collection_type_name_unique" ON "collection_types" USING btree (lower("name"));--> statement-breakpoint
ALTER TABLE "metadata_properties" ADD CONSTRAINT "metadata_properties_collection_type_id_collection_types_id_fk" FOREIGN KEY ("collection_type_id") REFERENCES "public"."collection_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "metadata_collection_type_key_unique" ON "metadata_properties" USING btree ("collection_type_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "metadata_global_key_unique" ON "metadata_properties" USING btree ("key") WHERE "metadata_properties"."collection_id" IS NULL AND "metadata_properties"."collection_type_id" IS NULL;--> statement-breakpoint
-- Preserve prior collection labels as shared types before removing the old array.
INSERT INTO collection_types(name)
SELECT min(trim(label)) FROM collections CROSS JOIN LATERAL jsonb_array_elements_text(types) AS label
WHERE trim(label) <> '' GROUP BY lower(trim(label)) ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO collection_types(name) VALUES ('Food'),('Nails'),('Places to visit') ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO collection_type_memberships(collection_id,collection_type_id)
SELECT DISTINCT c.id,t.id FROM collections c CROSS JOIN LATERAL jsonb_array_elements_text(c.types) AS label
JOIN collection_types t ON lower(t.name)=lower(trim(label)) ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Match an existing collection name only when it had no explicit type assignment.
INSERT INTO collection_type_memberships(collection_id,collection_type_id)
SELECT c.id,t.id FROM collections c JOIN collection_types t ON lower(c.name)=lower(t.name)
WHERE NOT EXISTS (SELECT 1 FROM collection_type_memberships m WHERE m.collection_id=c.id) ON CONFLICT DO NOTHING;
--> statement-breakpoint
ALTER TABLE "collections" DROP COLUMN "types";--> statement-breakpoint
ALTER TABLE "metadata_properties" ADD CONSTRAINT "metadata_scope_exclusive" CHECK ("metadata_properties"."collection_id" IS NULL OR "metadata_properties"."collection_type_id" IS NULL);