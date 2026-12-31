import { itemGroupInput, postDateRangeInput } from '../../domain/items/browsing'
import { instagramPostDate } from './post-date.server'
import { itemSortInput } from '../../domain/items/sorting'
import { missingInstagramVideo } from './missing-videos.server'
import { LibraryInputError } from './collections.server'
import { desc, eq, or, ilike, sql, and, isNull, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { savedItems, collections, itemCollections } from '../../db/schema'
import type { getDb } from '../../db/client.server'

export const editInput = z
  .object({
    id: z.uuid(),
    title: z.string().trim().max(500),
    notes: z.string().max(20000),
  })
  .strict()
// Catalog reference media has a separate color-set lifecycle, including favorites.
function archiveVisibility(alias = 'saved_items') {
  const t = sql.identifier(alias)
  return sql`(${t}.canonical_url NOT LIKE 'https://local.invalid/products/%' AND ${t}.canonical_url NOT LIKE 'https://local.invalid/swatches/%')`
}
export function libraryItemOrder(sort = 'saved-desc') {
  const order = itemSortInput.parse(sort)
  const direction = order.endsWith('-asc') ? sql`asc` : sql`desc`
  const author = sql`nullif(lower(trim(regexp_replace(coalesce(saved_items.metadata_overrides->>'creator', saved_items.creator, ''), '^@', ''))), '')`
  const title = sql`lower(coalesce(nullif(trim(saved_items.title), ''), saved_items.canonical_url))`
  const key = order.startsWith('author-')
    ? author
    : order.startsWith('title-')
      ? title
      : order.startsWith('updated-')
        ? savedItems.updatedAt
        : savedItems.savedAt
  return [
    desc(savedItems.pinned),
    sql`${key} ${direction} nulls last`,
    desc(savedItems.id),
  ]
}
export async function listItems(
  db: ReturnType<typeof getDb>,
  query: string,
  page: number,
  collection = 'all',
  hashtag = '',
  filter = 'all',
  selectAll = false,
  hashtagMode = 'exact',
  sort = 'saved-desc',
  visibleIds?: string[],
  mediaType = 'all',
  archiveFilter = 'all',
  browsing: { groupBy?: string; dateFrom?: string; dateTo?: string } = {},
) {
  const groupBy = itemGroupInput.parse(browsing.groupBy ?? 'none')
  const dates = postDateRangeInput.parse({
    from: browsing.dateFrom ?? '',
    to: browsing.dateTo ?? '',
  })
  const postDate = instagramPostDate()
  const order = libraryItemOrder(sort)
  const requestedIds = visibleIds
    ? z.array(z.uuid()).min(1).max(250).parse(visibleIds)
    : undefined
  const pattern = `%${query.replace(/[\\%_]/g, '\\$&')}%`
  const search = query
    ? or(
        ilike(savedItems.title, pattern),
        ilike(savedItems.notes, pattern),
        sql`exists(select 1 from jsonb_array_elements_text(saved_items.manual_hashtags) t where t ilike ${pattern})`,
        ilike(savedItems.canonicalUrl, pattern),
        ilike(savedItems.originalUrl, pattern),
        sql`coalesce(saved_items.metadata_overrides->>'creator',saved_items.creator) ilike ${pattern}`,
        sql`coalesce(saved_items.metadata_overrides->>'caption',saved_items.caption) ilike ${pattern}`,
      )
    : undefined
  // Derive source hashtags from stored captions; no Instagram requests or new schema.
  const hashtags = sql<
    string[]
  >`ARRAY(SELECT DISTINCT lower(m[2]) FROM regexp_matches(coalesce(saved_items.metadata_overrides->>'caption',saved_items.caption, ''), '(^|[^[:alnum:]_])#([[:alnum:]_]+)', 'g') AS m UNION SELECT jsonb_array_elements_text(saved_items.manual_hashtags) ORDER BY 1)`
  const classification = sql`coalesce(saved_items.source_metadata->>'mediaClassification',case when saved_items.content_type='video' then 'video-or-mixed' when saved_items.content_type='mixed' then 'mixed' when saved_items.content_type='image' and not (saved_items.source_metadata ? 'publicCapture') then 'image-only' else 'unknown' end)`
  const hasVideo = sql`exists(select 1 from archived_assets where item_id=saved_items.id and disabled_at is null and mime_type like 'video/%')`
  const groupKey =
    groupBy === 'author'
      ? sql<
          string | null
        >`nullif(lower(regexp_replace(trim(coalesce(saved_items.metadata_overrides->>'creator', saved_items.creator, '')), '^@', '')), '')`
      : groupBy === 'month'
        ? sql<string | null>`substring(${postDate},1,7)`
        : groupBy === 'status'
          ? sql<string | null>`${savedItems.workflow}`
          : groupBy === 'archive'
            ? sql<string | null>`${savedItems.archiveStatus}`
            : groupBy === 'media'
              ? sql<
                  string | null
                >`case when ${classification} in ('video-only','mixed','video-or-mixed') or ${hasVideo} then 'video' when ${classification} = 'image-only' then 'non-video' else 'unknown' end`
              : groupBy === 'hashtag'
                ? sql<string | null>`(${hashtags})[1]`
                : sql<string | null>`null::text`
  if (groupBy !== 'none')
    order.unshift(
      sql`${groupKey} ${groupBy === 'month' ? sql`desc` : sql`asc`} nulls last`,
    )
  const where = and(
    dates.from ? sql`${postDate} >= ${dates.from}` : undefined,
    dates.to ? sql`${postDate} <= ${dates.to}` : undefined,
    isNull(savedItems.deletedAt),
    archiveVisibility(),
    archiveFilter === 'missing-video'
      ? missingInstagramVideo()
      : archiveFilter === 'incomplete'
        ? and(
            eq(savedItems.source, 'instagram'),
            or(
              sql`${savedItems.archiveStatus} <> 'archived'`,
              missingInstagramVideo(),
            ),
          )
        : undefined,
    requestedIds ? inArray(savedItems.id, requestedIds) : undefined,
    filter === 'favorites'
      ? eq(savedItems.favorite, true)
      : filter === 'done' || filter === 'used'
        ? eq(savedItems.workflow, filter)
        : undefined,
    mediaType === 'video'
      ? sql`(${classification} in ('video-only','mixed','video-or-mixed') OR ${hasVideo})`
      : mediaType === 'non-video'
        ? sql`(${classification} = 'image-only' AND NOT ${hasVideo})`
        : mediaType === 'unknown'
          ? sql`(${classification} not in ('video-only','mixed','video-or-mixed','image-only') AND NOT ${hasVideo})`
          : undefined,
    search,
    collection === 'all'
      ? undefined
      : collection === 'unfiled'
        ? sql`NOT EXISTS (SELECT 1 FROM item_collections WHERE item_id = ${savedItems.id})`
        : sql`EXISTS (SELECT 1 FROM item_collections WHERE item_id = ${savedItems.id} AND collection_id = ${collection}::uuid)`,
    hashtag
      ? hashtagMode === 'similar'
        ? sql`exists(select 1 from unnest(${hashtags}) tag where tag ilike ${`%${hashtag.replace(/[\\%_]/g, '\\$&')}%`})`
        : sql`lower(${hashtag}) = ANY(${hashtags})`
      : undefined,
  )
  const rows = await db
    .select({
      groupKey,
      postDate,
      id: savedItems.id,
      canonicalUrl: savedItems.canonicalUrl,
      title: savedItems.title,
      notes: savedItems.notes,
      relatedLinks: savedItems.relatedLinks,
      savedAt: savedItems.savedAt,
      updatedAt: savedItems.updatedAt,
      favorite: savedItems.favorite,
      pinned: savedItems.pinned,
      workflow: savedItems.workflow,
      altText: savedItems.altText,
      manualHashtags: savedItems.manualHashtags,
      metadataOverrides: savedItems.metadataOverrides,
      contentType: savedItems.contentType,
      mediaClassification: classification,
      sourceCreator: savedItems.creator,
      sourceCaption: savedItems.caption,
      sourceMetadata: savedItems.sourceMetadata,
      creator: sql<string>`coalesce(saved_items.metadata_overrides->>'creator',saved_items.creator)`,
      caption: sql<string>`coalesce(saved_items.metadata_overrides->>'caption',saved_items.caption)`,
      archiveStatus: savedItems.archiveStatus,
      hashtags,
      assetCount: sql<number>`(select count(*)::int from archived_assets where item_id = saved_items.id and disabled_at is null)`,
      videoCount: sql<number>`(select count(*)::int from archived_assets where item_id = saved_items.id and mime_type like 'video/%' and disabled_at is null)`,
      collections: sql<
        { id: string; name: string }[]
      >`coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.name) from item_collections ic join collections c on c.id = ic.collection_id where ic.item_id = saved_items.id), '[]'::jsonb)`,
      mediaSlides: sql<
        { id: string; mimeType: string; altText: string | null }[]
      >`coalesce((select jsonb_agg(
        jsonb_build_object('id', id, 'mimeType', mime_type, 'altText', alt_text)
        order by position, id
      ) from archived_assets where item_id = saved_items.id and disabled_at is null
        and (mime_type like 'image/%' or mime_type like 'video/%')), '[]'::jsonb)`,
      previewAssetId: sql<
        string | null
      >`(select id from archived_assets where item_id = saved_items.id and mime_type like 'image/%' and disabled_at is null order by case when role='source-image' then 0 else 1 end, position, id limit 1)`,
    })
    .from(savedItems)
    .where(where)
    .orderBy(...order)
    .limit(requestedIds ? requestedIds.length : 26)
    .offset(requestedIds ? 0 : page * 25)
  const [matching] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(savedItems)
    .where(where)
  const folders = await db
    .select({
      id: collections.id,
      name: collections.name,
      pinned: collections.pinned,
      favorite: collections.favorite,
      count: sql<number>`count(${itemCollections.itemId})::int`,
    })
    .from(collections)
    .leftJoin(
      itemCollections,
      sql`${collections.id}=${itemCollections.collectionId} AND EXISTS(select 1 from saved_items si where si.id=item_collections.item_id AND si.deleted_at IS NULL AND ${archiveVisibility('si')})`,
    )
    .groupBy(collections.id)
    .orderBy(desc(collections.pinned), collections.name)
  const [totals] = await db
    .select({
      all: sql<number>`count(*)::int`,
      unfiled: sql<number>`count(*) filter (where not exists (select 1 from item_collections where item_id = saved_items.id))::int`,
    })
    .from(savedItems)
    .where(and(isNull(savedItems.deletedAt), archiveVisibility()))
  const facets = await db
    .select({ tag: sql<string>`h.tag`, count: sql<number>`count(*)::int` })
    .from(savedItems)
    .innerJoin(sql`lateral unnest(${hashtags}) as h(tag)`, sql`true`)
    .where(and(isNull(savedItems.deletedAt), archiveVisibility()))
    .groupBy(sql`h.tag`)
    .orderBy(sql`h.tag`)
    .limit(100)
  let selectionIds: string[] | undefined
  if (selectAll) {
    const selected = await db
      .select({ id: savedItems.id })
      .from(savedItems)
      .where(where)
      .orderBy(...order)
      .limit(501)
    if (selected.length > 500)
      throw new LibraryInputError(
        'Select at most 500 matching items; narrow the filters first.',
      )
    selectionIds = selected.map((x) => x.id)
  }
  const groups =
    groupBy === 'none'
      ? []
      : await db
          .select({ key: groupKey, count: sql<number>`count(*)::int` })
          .from(savedItems)
          .where(where)
          .groupBy(groupKey)
          .orderBy(
            sql`${groupKey} ${groupBy === 'month' ? sql`desc` : sql`asc`} nulls last`,
          )
  return {
    groups,
    selectionIds,
    items: requestedIds ? rows : rows.slice(0, 25),
    hasMore: rows.length > 25,
    total: matching.count,
    totalPages: Math.max(1, Math.ceil(matching.count / 25)),
    collections: folders,
    hashtags: facets,
    totals,
  }
}
export async function editItem(db: ReturnType<typeof getDb>, raw: unknown) {
  const { id, title, notes } = editInput.parse(raw)
  const [item] = await db
    .update(savedItems)
    .set({ title, notes })
    .where(eq(savedItems.id, id))
    .returning()
  return item
}
