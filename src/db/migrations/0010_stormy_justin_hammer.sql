DROP INDEX "catalog_task_identity";--> statement-breakpoint
ALTER TABLE "catalog_import_tasks" ADD COLUMN "set_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_import_tasks" ADD CONSTRAINT "catalog_import_tasks_set_id_color_sets_id_fk" FOREIGN KEY ("set_id") REFERENCES "public"."color_sets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_task_identity" ON "catalog_import_tasks" USING btree ("import_id","kind","url","set_id");