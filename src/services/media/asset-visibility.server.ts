import { sql } from 'drizzle-orm'
import type { getDb } from '../../db/client.server'
export async function supersedePreviews(
  db: Pick<ReturnType<typeof getDb>, 'execute'>,
  itemId: string,
) {
  // Keep bytes and metadata; only known source previews are superseded, never local uploads/videos.
  await db.execute(sql`update archived_assets a set disabled_at=now(),disabled_reason='superseded-preview'
 where a.item_id=${itemId}::uuid and a.disabled_at is null and a.disabled_reason is null
 and a.mime_type like 'image/%' and exists(select 1 from archived_assets full_image where full_image.item_id=a.item_id and full_image.role='source-image' and full_image.disabled_at is null)
 and (a.role='preview' or (a.role='original' and a.original_url ~ '^https://[^/]+\\.(cdninstagram\\.com|fbcdn\\.net)/' and exists(select 1 from saved_items i where i.id=a.item_id and i.source='instagram' and i.source_metadata ? 'publicCapture') and a.created_at<(select min(created_at) from archived_assets where item_id=a.item_id and role='source-image' and disabled_at is null)))`)
}
