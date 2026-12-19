import { parseArgs } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { writeFile } from 'node:fs/promises'
import { sql, eq } from 'drizzle-orm'
import { getDb } from '../src/db/client.server'
import { archivedAssets, savedItems } from '../src/db/schema'
import { mediaStore } from '../src/services/media/storage.server'
import { requireFeature } from '../src/services/settings/features.server'
import { archiveMissingPostVideos } from '../src/services/media/video-download.server'
import { missingInstagramVideo } from '../src/services/library/missing-videos.server'
const { values } = parseArgs({
  options: {
    apply: { type: 'boolean', default: false },
    collection: { type: 'string' },
    limit: { type: 'string' },
    report: { type: 'string' },
  },
})
const limit = values.limit === undefined ? 10000 : Number(values.limit)
if (!Number.isInteger(limit) || limit < 1)
  throw new Error('Use a positive --limit.')
const db = getDb()
const results: Record<string, unknown>[] = []
try {
  const collection = values.collection?.trim()
  if (values.collection !== undefined && !collection)
    throw new Error('Provide a collection name with --collection.')
  const { rows } = await db.execute<{ id: string }>(sql`
    select i.id from saved_items i
    where i.deleted_at is null and ${missingInstagramVideo('i')}
    ${
      collection
        ? sql`and exists (
      select 1 from item_collections ic join collections c on c.id = ic.collection_id
      where ic.item_id = i.id and lower(c.name) = lower(${collection})
    )`
        : sql``
    }
    order by i.saved_at limit ${limit}`)
  console.log(JSON.stringify({ selected: rows.length, apply: values.apply }))
  if (values.apply) {
    await requireFeature(db, 'capture')
    const store = mediaStore()
    for (const [index, item] of rows.entries()) {
      if (index) await delay(30000)
      try {
        const result = await db.transaction(async (tx) => {
          const lock = await tx.execute(
            sql`select pg_try_advisory_xact_lock(741920) as acquired`,
          )
          if (!lock.rows[0]?.acquired)
            throw new Error('Another capture is active; stopped.')
          const [current] = await tx
            .select()
            .from(savedItems)
            .where(eq(savedItems.id, item.id))
            .for('update')
          if (!current || current.deletedAt)
            throw new Error('Item is no longer active.')
          const existing = await tx
            .select()
            .from(archivedAssets)
            .where(eq(archivedAssets.itemId, item.id))
          return archiveMissingPostVideos(tx, store, current, existing)
        })
        results.push(result)
        console.log(JSON.stringify(result))
      } catch (error) {
        // Never print exception text containing signed media URLs or browser state.
        const message =
          error instanceof Error ? error.message : 'Video download failed.'
        results.push({
          itemId: item.id,
          failed: true,
          reason: message
            .replace(/https?:\/\/\S+/g, '[source URL]')
            .slice(0, 400),
        })
        console.log(JSON.stringify(results.at(-1)))
        process.exitCode = 1
        break // Source/access/local failures need review, without automatic retry.
      } finally {
        if (values.report)
          await writeFile(values.report, JSON.stringify(results, null, 2), {
            mode: 0o600,
          })
      }
    }
  }
} finally {
  await db.$client.end()
}
