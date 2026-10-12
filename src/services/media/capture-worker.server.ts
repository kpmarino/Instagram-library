import sharp from 'sharp'
import { createCaptureTrace, traceUrl } from '../../domain/media/capture-trace'
import { supersedePreviews } from './asset-visibility.server'
import { createHash } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import type { getDb } from '../../db/client.server'
import {
  auditEvents,
  archivedAssets,
  captureJobItems,
  captureJobs,
  captureQueue,
  savedItems,
} from '../../db/schema'
import {
  mutateCaptureQueue,
  readCaptureQueue,
} from '../library/capture-queue.server'
import { downloadPublicPost, CaptureStopped } from './public-instagram.server'
import type { MediaStore } from './storage.server'
// The worker also holds a process-lifetime DB advisory lock (in scripts/capture-worker.ts).
export async function captureQueueTick(
  db: ReturnType<typeof getDb>,
  store: MediaStore,
  download = downloadPublicPost,
  now = new Date(),
) {
  const queue = await readCaptureQueue(db)
  if (
    queue.control.paused ||
    !queue.jobs.some((j) => ['queued', 'active'].includes(j.status))
  )
    return 'idle'
  if (
    !queue.current &&
    ((queue.control.nextPostAt && now < new Date(queue.control.nextPostAt)) ||
      (!queue.jobs.some((j) => j.status === 'active') &&
        queue.control.nextCollectionAt &&
        now < new Date(queue.control.nextCollectionAt)))
  )
    return 'waiting'
  await mutateCaptureQueue(db, 'queue-next', {}, now)
  const current = (await readCaptureQueue(db)).current
  if (!current) return 'waiting'
  const { trace, record } = createCaptureTrace(current.jobId, current.itemId)
  try {
    const result = await db.transaction(async (tx) => {
      const lock = await tx.execute(
        sql`select pg_try_advisory_xact_lock(741920) as acquired`,
      )
      if (!lock.rows[0]?.acquired) return false
      const [job] = await tx
        .select()
        .from(captureJobs)
        .where(
          and(
            eq(captureJobs.id, current.jobId),
            eq(captureJobs.status, 'active'),
          ),
        )
        .for('update')
      if (!job) return false
      const [pending] = await tx
        .select()
        .from(captureJobItems)
        .where(
          and(
            eq(captureJobItems.jobId, current.jobId),
            eq(captureJobItems.itemId, current.itemId),
            eq(captureJobItems.status, 'awaiting_capture'),
          ),
        )
      if (!pending) return false
      const [control] = await tx.select().from(captureQueue)
      if (control?.paused) return false
      const [item] = await tx
        .select()
        .from(savedItems)
        .where(eq(savedItems.id, current.itemId))
        .for('update')
      if (item.deletedAt) return { stopReason: undefined, skipped: true }
      const captureSignal = AbortSignal.timeout(120000)
      record(
        'capture',
        'started',
        'capture-worker.server.ts:captureQueueTick',
        { url: traceUrl(item.originalUrl), forceRefresh: job.forceRefresh },
      )
      const source = await download(
        item.originalUrl,
        undefined,
        captureSignal,
        record,
      )
      record(
        'download',
        'completed',
        'capture-worker.server.ts:captureQueueTick',
        { files: source.files.length },
      )
      const existing = await tx
        .select()
        .from(archivedAssets)
        .where(eq(archivedAssets.itemId, item.id))
      const hashes = new Set(existing.map((a) => a.sha256))
      let position = Math.max(-1, ...existing.map((a) => a.position)) + 1
      let stopReason = source.stopReason
      for (const file of source.files) {
        if (file.mime.startsWith('image/')) {
          try {
            const image = await sharp(file.bytes).metadata()
            record(
              'image dimensions',
              'decoded',
              'capture-worker.server.ts:captureQueueTick',
              {
                width: image.width || 0,
                height: image.height || 0,
                format: image.format || 'unknown',
              },
            )
          } catch {
            record(
              'image dimensions',
              'unavailable',
              'capture-worker.server.ts:captureQueueTick',
            )
          }
        }
        const hash = createHash('sha256').update(file.bytes).digest('hex')
        record(
          'archive',
          hashes.has(hash) ? 'duplicate' : 'new file',
          'capture-worker.server.ts:captureQueueTick',
          { bytes: file.bytes.byteLength, mime: file.mime, sha256: hash },
        )
        if (hashes.has(hash)) {
          if (job.forceRefresh) {
            const old = existing.find((asset) => asset.sha256 === hash)
            try {
              await store.put(
                old?.objectKey ?? `items/${item.id}/${hash}`,
                file.bytes,
                file.mime,
                captureSignal,
              )
            } catch {
              record(
                'storage',
                'failed',
                'capture-worker.server.ts:captureQueueTick',
                { reason: 'Storage write failed' },
              )
              stopReason = 'Media storage failed. Review before resuming.'
              break
            }
          }
          if (
            source.metadata.imageSelection === 'rendered-cdn' &&
            file.mime.startsWith('image/')
          )
            await tx
              .update(archivedAssets)
              .set({
                role: 'source-image',
                originalUrl: file.originalUrl,
                disabledAt: sql`case when disabled_reason='superseded-preview' then null else disabled_at end`,
                disabledReason: sql`case when disabled_reason='superseded-preview' then null else disabled_reason end`,
              })
              .where(
                and(
                  eq(archivedAssets.itemId, item.id),
                  eq(archivedAssets.sha256, hash),
                ),
              )
          continue
        }
        if (hashes.size >= 20) {
          stopReason =
            'Post already has 20 archived files. Review before resuming.'
          break
        }
        const key = `items/${item.id}/${hash}`
        try {
          await store.put(key, file.bytes, file.mime, captureSignal)
        } catch {
          record(
            'storage',
            'failed',
            'capture-worker.server.ts:captureQueueTick',
            { reason: 'Storage write failed' },
          )
          stopReason = 'Media storage failed. Review before resuming.'
          break
        }
        await tx.insert(archivedAssets).values({
          itemId: item.id,
          bucket: store.bucket,
          objectKey: key,
          originalUrl: file.originalUrl,
          role: file.mime.startsWith('video/')
            ? 'original'
            : source.metadata.imageSelection === 'rendered-cdn'
              ? 'source-image'
              : 'preview',
          mimeType: file.mime,
          byteSize: file.bytes.byteLength,
          sha256: hash,
          position: position++,
        })
        hashes.add(hash)
      }
      if (!hashes.size) throw new Error('No media was archived.')
      await supersedePreviews(tx, item.id)
      await tx
        .update(savedItems)
        .set({
          source: 'instagram',
          sourceId: source.sourceId,
          title: item.title || source.title,
          contentType: source.contentType,
          caption: source.caption || item.caption,
          creator: source.creator || item.creator,
          archiveStatus:
            item.archiveStatus === 'archived' ? 'archived' : 'partial',
          sourceMetadata: {
            ...item.sourceMetadata,
            ...source.metadata,
            publicCapture: {
              capturedAt: new Date().toISOString(),
              method: 'public-page',
              completeness: 'public-preview-only',
            },
          },
        })
        .where(eq(savedItems.id, item.id))
      return { stopReason, skipped: false }
    })
    if (!result) {
      trace.outcome = 'busy'
      return 'busy'
    }
    if (result.stopReason) {
      trace.outcome = 'blocked'
      record(
        'capture',
        'stopped',
        'capture-worker.server.ts:captureQueueTick',
        { reason: result.stopReason },
      )
      await mutateCaptureQueue(db, 'queue-block', {
        reason: 'Capture failed',
        detail: result.stopReason.slice(0, 240),
      })
      return 'blocked'
    }
    await mutateCaptureQueue(
      db,
      'queue-finish-post',
      {
        jobId: current.jobId,
        itemId: current.itemId,
        outcome: result.skipped ? 'skipped' : 'captured',
      },
      new Date(),
    )
    trace.outcome = result.skipped ? 'skipped' : 'captured'
    record(
      'capture',
      trace.outcome,
      'capture-worker.server.ts:captureQueueTick',
    )
    return 'captured'
  } catch (error) {
    trace.outcome = 'blocked'
    record('capture', 'stopped', 'capture-worker.server.ts:captureQueueTick', {
      errorType: error instanceof Error ? error.name : 'Unknown',
      reason:
        error instanceof CaptureStopped
          ? error.message.slice(0, 240)
          : 'Unexpected failure; raw exception omitted to protect credentials',
    })
    // No automatic retries, credentials, alternate identities or access workarounds.
    await mutateCaptureQueue(db, 'queue-block', {
      reason: 'Capture failed',
      detail:
        error instanceof CaptureStopped
          ? error.message.slice(0, 240)
          : 'Capture failed. Review source availability or local storage before resuming.',
    })
    console.error(
      'Capture queue stopped. Review the queue status; no automatic retry.',
    )
    return 'blocked'
  } finally {
    // Outside the media transaction: failures remain reviewable after rollback.
    if (trace.events.length) {
      try {
        await db.insert(auditEvents).values({
          kind: 'capture_debug',
          actor: 'capture-worker',
          detail: JSON.stringify(trace),
        })
      } catch {
        console.error('Capture debug log could not be saved.')
      }
    }
  }
}
