CREATE TABLE "catalog_import_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"import_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"url" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_task_kind" CHECK ("catalog_import_tasks"."kind" IN ('page','product')),
	CONSTRAINT "catalog_task_status" CHECK ("catalog_import_tasks"."status" IN ('pending','running','complete','skipped','failed'))
);
--> statement-breakpoint
CREATE TABLE "catalog_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"brand" text NOT NULL,
	"root_url" text NOT NULL,
	"options" jsonb NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"actor" text NOT NULL,
	"discovered" boolean DEFAULT false NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_import_status" CHECK ("catalog_imports"."status" IN ('queued','running','paused','complete','cancelled'))
);
--> statement-breakpoint
ALTER TABLE "catalog_import_tasks" ADD CONSTRAINT "catalog_import_tasks_import_id_catalog_imports_id_fk" FOREIGN KEY ("import_id") REFERENCES "public"."catalog_imports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_task_identity" ON "catalog_import_tasks" USING btree ("import_id","kind","url");