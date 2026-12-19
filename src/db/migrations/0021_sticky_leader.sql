ALTER TABLE "capture_job_items" ADD COLUMN "issue" jsonb;--> statement-breakpoint
ALTER TABLE "capture_queue" ADD COLUMN "stop_category" text;