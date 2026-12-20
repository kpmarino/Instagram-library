import { and, eq, isNull, sql } from 'drizzle-orm'
import {
  archivedAssets,
  savedItems,
  captureJobs,
  captureJobItems,
  auditEvents,
} from '../../db/schema'
import type { getDb } from '../../db/client.server'
import type { MediaStore } from '../media/storage.server'
import { inspectStoredImage } from '../media/retained-images.server'
import { captureCompleteness } from '../../domain/media/capture-completeness'
// Local storage and database only. No Instagram requests, queue resume or deletion.
export async function auditCaptures(
  db: ReturnType<typeof getDb>,
  store: MediaStore,
  backfill = false,
) {
  return db.transaction(async (tx) => {
    const lock = await tx.execute(
      sql`select pg_try_advisory_xact_lock(741920) as acquired`,
    )
    if (!lock.rows[0]?.acquired)
      throw Error('A capture is in flight. Audit was not run.')
    const items = await tx
      .select()
      .from(savedItems)
      .where(
        and(eq(savedItems.source, 'instagram'), isNull(savedItems.deletedAt)),
      )
    const assets = await tx.select().from(archivedAssets)
    const pending = await tx
      .select({ itemId: captureJobItems.itemId })
      .from(captureJobItems)
      .innerJoin(captureJobs, eq(captureJobs.id, captureJobItems.jobId))
      .where(
        sql`${captureJobs.status} in ('queued','active') and ${captureJobItems.status} in ('queued','awaiting_capture')`,
      )
    const pendingIds = new Set(pending.map((a) => a.itemId))
    const logs = await tx
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.kind, 'capture_debug'))
    const deleted = new Set<string>()
    for (const log of logs) {
      try {
        const trace = JSON.parse(log.detail ?? 'null')
        if (
          trace?.events?.some(
            (e: { outcome: string }) => e.outcome === 'source-deleted',
          )
        )
          deleted.add(trace.itemId)
      } catch {
        /* Older non-JSON logs are not source evidence. */
      }
    }
    let dimensionsUpdated = 0,
      checkedImages = 0
    const results = []
    for (const item of items) {
      if (deleted.has(item.id)) continue
      const own = assets.filter((a) => a.itemId === item.id)
      const valid = new Set<string>()
      for (const asset of own) {
        if (asset.disabledAt || !asset.mimeType.startsWith('image/')) continue
        checkedImages++
        const dimensions = await inspectStoredImage(asset, store)
        if (!dimensions) continue
        valid.add(asset.id)
        if (
          backfill &&
          (asset.width !== dimensions.width ||
            asset.height !== dimensions.height)
        ) {
          await tx
            .update(archivedAssets)
            .set(dimensions)
            .where(eq(archivedAssets.id, asset.id))
          dimensionsUpdated++
        }
      }
      const reasons = captureCompleteness(item, own, valid)
      if (reasons.length)
        results.push({
          itemId: item.id,
          title: item.title,
          reasons,
          pending: pendingIds.has(item.id),
          refreshable: reasons.some(
            (reason) => reason !== 'video-recording-needed',
          ),
        })
    }
    return {
      scanned: items.length,
      checkedImages,
      dimensionsUpdated,
      ignoredDeleted: deleted.size,
      items: results,
    }
  })
}
