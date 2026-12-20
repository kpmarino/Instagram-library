import { sql } from 'drizzle-orm'

export function missingInstagramVideo(alias = 'saved_items') {
  const item = sql.identifier(alias)
  return sql`(
    ${item}.source = 'instagram'
    and (${item}.content_type in ('video', 'mixed')
      or ${item}.canonical_url ~ '/(reels?|tv)/'
      or ${item}.source_metadata->>'mediaClassification' in ('video-only', 'mixed', 'video-or-mixed')
      or ${item}.source_metadata->'retrieval'->>'objectType' in ('video', 'mixed')
      or exists (select 1 from item_tags it join tags t on t.id = it.tag_id
        where it.item_id = ${item}.id and t.name ilike '%video%'))
    and not exists (select 1 from archived_assets a where a.item_id = ${item}.id
      and a.mime_type like 'video/%' and a.disabled_at is null)
  )`
}
