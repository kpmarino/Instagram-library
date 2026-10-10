CREATE TABLE "capture_job_items" (
	"job_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	CONSTRAINT "capture_job_items_job_id_item_id_pk" PRIMARY KEY("job_id","item_id"),
	CONSTRAINT "capture_item_status_valid" CHECK ("capture_job_items"."status" IN ('queued','awaiting_capture','captured','skipped'))
);
--> statement-breakpoint
CREATE TABLE "capture_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" text NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"cooldown_minutes" integer DEFAULT 20 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	CONSTRAINT "capture_job_status_valid" CHECK ("capture_jobs"."status" IN ('queued','active','completed','cancelled')),
	CONSTRAINT "capture_cooldown_valid" CHECK ("capture_jobs"."cooldown_minutes" BETWEEN 10 AND 30)
);
--> statement-breakpoint
CREATE TABLE "capture_queue" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"paused" integer DEFAULT 0 NOT NULL,
	"stop_reason" text,
	"next_collection_at" timestamp with time zone,
	"next_post_at" timestamp with time zone,
	CONSTRAINT "capture_queue_singleton" CHECK ("capture_queue"."id" = 1),
	CONSTRAINT "capture_queue_paused_valid" CHECK ("capture_queue"."paused" IN (0,1))
);
--> statement-breakpoint
ALTER TABLE "capture_job_items" ADD CONSTRAINT "capture_job_items_job_id_capture_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."capture_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "capture_job_items" ADD CONSTRAINT "capture_job_items_item_id_saved_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."saved_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "capture_single_active" ON "capture_jobs" USING btree ((1)) WHERE "capture_jobs"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "capture_scope_open_unique" ON "capture_jobs" USING btree ("scope") WHERE "capture_jobs"."status" IN ('queued','active');