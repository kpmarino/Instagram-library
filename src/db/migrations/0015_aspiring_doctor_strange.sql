ALTER TABLE "archived_assets" ADD COLUMN "disabled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "archived_assets" ADD COLUMN "disabled_reason" text;--> statement-breakpoint
UPDATE archived_assets a SET disabled_at=now(),disabled_reason='superseded-preview'
WHERE a.disabled_at IS NULL AND a.mime_type LIKE 'image/%'
AND EXISTS(SELECT 1 FROM archived_assets full_image WHERE full_image.item_id=a.item_id AND full_image.role='source-image' AND full_image.disabled_at IS NULL)
AND (a.role='preview' OR (a.role='original' AND a.original_url ~ '^https://[^/]+\.(cdninstagram\.com|fbcdn\.net)/'
AND EXISTS(SELECT 1 FROM saved_items i WHERE i.id=a.item_id AND i.source='instagram' AND i.source_metadata ? 'publicCapture')
AND a.created_at<(SELECT min(created_at) FROM archived_assets WHERE item_id=a.item_id AND role='source-image' AND disabled_at IS NULL)));
