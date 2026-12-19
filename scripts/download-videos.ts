import { parseArgs } from 'node:util'
import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { writeFile } from 'node:fs/promises'
import { sql, eq } from 'drizzle-orm'
import { getDb } from '../src/db/client.server'
import { archivedAssets, savedItems } from '../src/db/schema'
import { mediaStore } from '../src/services/media/storage.server'
import { requireFeature } from '../src/services/settings/features.server'
import { downloadPostVideos } from '../src/services/media/video-download.server'
const { values } = parseArgs({
  options: {
    apply: { type: 'boolean', default: false },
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
  const { rows } = await db.execute<{ id: string; original_url: string }>(sql`
    select i.id, i.original_url from saved_items i
    where i.deleted_at is null and i.source='instagram'
    and (i.content_type in ('video','mixed')
      or i.source_metadata->'retrieval'->>'objectType' in ('video','mixed')
      or exists (select 1 from item_tags it join tags t on t.id=it.tag_id
        where it.item_id=i.id and t.name ilike '%video%'))
    and not exists (select 1 from archived_assets a where a.item_id=i.id
      and a.mime_type like 'video/%' and a.disabled_at is null)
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
          if (
            existing.some(
              (a) => !a.disabledAt && a.mimeType.startsWith('video/'),
            )
          )
            return { itemId: item.id, skipped: true }
          const files = await downloadPostVideos(item.original_url)
          if (existing.length + files.length > 20)
            throw new Error('Post exceeds 20 attached assets.')
          let position = Math.max(-1, ...existing.map((a) => a.position)) + 1
          for (const file of files) {
            const hash = createHash('sha256').update(file.bytes).digest('hex')
            if (existing.some((a) => a.sha256 === hash)) continue
            const key = `items/${item.id}/${hash}`
            await store.put(key, file.bytes, file.mime)
            // Read back stored bytes before recording a successful attachment.
            const stored = await store.get(store.bucket, key)
            const bytes = Buffer.from(
              await new Response(stored.body).arrayBuffer(),
            )
            if (createHash('sha256').update(bytes).digest('hex') !== hash)
              throw new Error('Stored video checksum does not match.')
            await tx.insert(archivedAssets).values({
              itemId: item.id,
              bucket: store.bucket,
              objectKey: key,
              originalUrl: file.url,
              role: 'source-video',
              mimeType: file.mime,
              byteSize: file.bytes.length,
              sha256: hash,
              width: file.width,
              height: file.height,
              position: position++,
            })
          }
          await tx
            .update(savedItems)
            .set({
              archiveStatus: 'partial',
              updatedAt: new Date(),
              sourceMetadata: {
                ...current.sourceMetadata,
                videoDownload: {
                  method: 'public-post-video-file',
                  capturedAt: new Date().toISOString(),
                  slides: files.map((f) => ({
                    slide: f.slide,
                    duration: f.duration,
                    width: f.width,
                    height: f.height,
                  })),
                  completeness: 'exposed-video-files-only',
                },
              },
            })
            .where(eq(savedItems.id, item.id))
          return {
            itemId: item.id,
            saved: files.length,
            bytes: files.reduce((s, f) => s + f.bytes.length, 0),
          }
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
