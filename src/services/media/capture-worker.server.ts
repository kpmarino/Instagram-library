import type { determineRetrieval } from '../../domain/media/retrieval'
import { captureTiming } from '../../domain/media/capture-timing'
import { readFeaturePolicy } from '../settings/features.server'
import { retainedImageCount } from './retained-images.server'
import { captureIssue, stopsQueue } from '../../domain/media/capture-issue'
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
import { CaptureStopped } from './public-instagram.server'
import {
  archiveMissingPostVideos,
  downloadPostVideos,
  PublishedVideoUnavailable,
} from './video-download.server'
import { downloadRenderedPost } from './rendered-instagram.server'
import type { MediaStore } from './storage.server'
// The worker also holds a process-lifetime DB advisory lock (in scripts/capture-worker.ts).
export async function captureQueueTick(
  db: ReturnType<typeof getDb>,
  store: MediaStore,
  download = downloadRenderedPost,
  now = new Date(),
  downloadVideos = downloadPostVideos,
) {
  const { flags } = await readFeaturePolicy(db)
  if (flags.readOnly || !flags.capture) return 'idle'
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
  const { trace, record: recordTrace } = createCaptureTrace(
    current.jobId,
    current.itemId,
  )
  const record = flags.debugTools ? recordTrace : () => {}
  let retainedImages = 0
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
      if (item.deletedAt)
        return {
          stopReason: undefined,
          issueCategory: undefined,
          skipped: true,
        }
      const existing = await tx
        .select()
        .from(archivedAssets)
        .where(eq(archivedAssets.itemId, item.id))
      if (job.videoOnly) {
        try {
          const result = await archiveMissingPostVideos(
            tx,
            store,
            item,
            existing,
            downloadVideos,
          )
          return {
            skipped: 'skipped' in result,
            stopReason: undefined,
            issueCategory: undefined,
          }
        } catch (error) {
          if (!(error instanceof PublishedVideoUnavailable)) throw error
        }
      }
      retainedImages = await retainedImageCount(existing, store)
      const browser = item.sourceMetadata.browserCapture as
        | { reachedEnd?: boolean; method?: string; assets?: unknown[] }
        | undefined
      const completeBrowser =
        browser?.method === 'browser-cdn' && browser.reachedEnd === true
      const missingSlides =
        !completeBrowser &&
        (Boolean(item.sourceMetadata.carouselNeedsBrowser) ||
          Number(item.sourceMetadata.missingImages) > 0 ||
          (
            item.sourceMetadata.carouselWalk as
              { reachedEnd?: boolean } | undefined
          )?.reachedEnd === false ||
          ((
            item.sourceMetadata.carouselWalk as
              { reachedEnd?: boolean } | undefined
          )?.reachedEnd !== true &&
            Number(item.sourceMetadata.carouselSlideCount) >
              existing.filter((a) => !a.disabledAt && a.role === 'source-image')
                .length))
      record(
        'retained images',
        'validated',
        'capture-worker.server.ts:captureQueueTick',
        { images: retainedImages, missingSlides },
      )
      const expectedImages = Math.max(
        existing.filter(
          (a) =>
            !a.disabledAt &&
            a.role === 'source-image' &&
            a.mimeType.startsWith('image/'),
        ).length,
        completeBrowser ? (browser?.assets?.length ?? 0) : 0,
      )
      const retainedVideoMissing =
        (['video', 'mixed'].includes(item.contentType ?? '') ||
          /\/(reels?|tv)\//.test(item.originalUrl) ||
          ['video-only', 'video-or-mixed', 'mixed'].includes(
            String(item.sourceMetadata.mediaClassification),
          )) &&
        !existing.some(
          (asset) => !asset.disabledAt && asset.mimeType.startsWith('video/'),
        )
      if (
        !job.videoOnly &&
        retainedImages &&
        retainedImages === expectedImages &&
        !missingSlides &&
        !retainedVideoMissing
      ) {
        return {
          skipped: false,
          stopReason: undefined,
          issueCategory: 'video-needed' as const,
        }
      }
      const captureSignal = AbortSignal.timeout(
        captureTiming.operationTimeoutMs,
      )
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
      const files = job.videoOnly
        ? source.files.filter((file) => file.mime.startsWith('video/'))
        : source.files
      if (job.videoOnly && !files.length)
        throw new CaptureStopped(
          stopsQueue(source.issueCategory ?? 'video-needed')
            ? source.stopReason || 'Video capture stopped.'
            : 'No video could be downloaded or recorded. Use Record video for this post.',
          stopsQueue(source.issueCategory ?? 'video-needed')
            ? source.issueCategory
            : 'video-needed',
        )
      const hashes = new Set(existing.map((a) => a.sha256))
      let position = Math.max(-1, ...existing.map((a) => a.position)) + 1
      let stopReason = source.stopReason
      let issueCategory = source.issueCategory
      for (const file of files) {
        let dimensions: { width?: number; height?: number } = {}
        if (file.mime.startsWith('image/')) {
          try {
            const image = await sharp(file.bytes).metadata()
            if (image.width && image.height)
              dimensions = { width: image.width, height: image.height }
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
          if (dimensions.width)
            await tx
              .update(archivedAssets)
              .set(dimensions)
              .where(
                and(
                  eq(archivedAssets.itemId, item.id),
                  eq(archivedAssets.sha256, hash),
                ),
              )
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
              issueCategory = 'local-failure'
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
          issueCategory = 'local-failure'
          break
        }
        await tx.insert(archivedAssets).values({
          itemId: item.id,
          bucket: store.bucket,
          objectKey: key,
          originalUrl: file.originalUrl,
          role: file.mime.startsWith('video/')
            ? (file.role ?? 'original')
            : source.metadata.imageSelection === 'rendered-cdn'
              ? 'source-image'
              : 'preview',
          mimeType: file.mime,
          byteSize: file.bytes.byteLength,
          ...dimensions,
          sha256: hash,
          position: position++,
        })
        hashes.add(hash)
      }
      const retrieval = (
        source.metadata as { retrieval?: ReturnType<typeof determineRetrieval> }
      ).retrieval
      if (
        !source.files.length &&
        !(source.urls.length === 0 && retrieval?.videoMethod === 'recording')
      )
        throw new CaptureStopped('No media was downloaded.', 'missing-media')
      if (!job.videoOnly) await supersedePreviews(tx, item.id)
      await tx
        .update(savedItems)
        .set({
          source: 'instagram',
          sourceId: source.sourceId,
          title: item.title || source.title,
          contentType:
            ['video', 'mixed'].includes(item.contentType ?? '') &&
            source.contentType === 'image'
              ? item.contentType
              : source.contentType,
          caption: source.caption || item.caption,
          creator: source.creator || item.creator,
          archiveStatus:
            item.archiveStatus === 'archived' ? 'archived' : 'partial',
          sourceMetadata: {
            ...item.sourceMetadata,
            ...source.metadata,
            mediaClassification:
              retrieval?.evidence === 'active-dom' &&
              retrieval.objectType !== 'unknown'
                ? source.metadata.mediaClassification
                : source.metadata.mediaClassification === 'mixed'
                  ? 'mixed'
                  : ['image-only', 'video-only', 'mixed'].includes(
                        String(item.sourceMetadata?.mediaClassification),
                      )
                    ? item.sourceMetadata.mediaClassification
                    : source.metadata.mediaClassification,
            publicCapture: {
              capturedAt: new Date().toISOString(),
              method: source.metadata.renderedBrowser
                ? 'rendered-page'
                : 'public-page',
              completeness: 'public-preview-only',
            },
          },
        })
        .where(eq(savedItems.id, item.id))
      const videoMissing =
        (['video', 'mixed'].includes(source.contentType) ||
          ['video', 'mixed'].includes(item.contentType ?? '') ||
          ['video-only', 'video-or-mixed', 'mixed'].includes(
            String(item.sourceMetadata?.mediaClassification),
          )) &&
        !source.files.some((f) => f.mime.startsWith('video/')) &&
        !existing.some((a) => !a.disabledAt && a.mimeType.startsWith('video/'))
      if (!stopReason && videoMissing)
        stopReason =
          'Automatic playback recording was unavailable or incomplete. Use Record video for this post.'
      if (!job.videoOnly && !stopReason && source.metadata.carouselNeedsBrowser)
        stopReason =
          'Exposed images saved; remaining carousel slides need browser review.'
      issueCategory ??= videoMissing ? 'video-needed' : 'incomplete'
      return { stopReason, issueCategory, skipped: false }
    })
    if (!result) {
      trace.outcome = 'busy'
      return 'busy'
    }
    if (result.stopReason)
      throw new CaptureStopped(result.stopReason, result.issueCategory)
    await mutateCaptureQueue(
      db,
      'queue-finish-post',
      {
        jobId: current.jobId,
        itemId: current.itemId,
        outcome: result.skipped ? 'skipped' : 'captured',
        ...(result.skipped ? { issue: null } : {}),
      },
      new Date(),
    )
    trace.outcome = result.skipped ? 'skipped' : 'captured'
    record(
      'capture',
      trace.outcome,
      'capture-worker.server.ts:captureQueueTick',
    )
    return result.skipped ? 'skipped' : 'captured'
  } catch (error) {
    if (
      error instanceof CaptureStopped &&
      error.category === 'source-deleted'
    ) {
      await mutateCaptureQueue(
        db,
        'queue-finish-post',
        {
          jobId: current.jobId,
          itemId: current.itemId,
          outcome: 'skipped',
          issue: null,
        },
        new Date(),
      )
      trace.outcome = 'skipped'
      record(
        'capture',
        'source-deleted',
        'capture-worker.server.ts:captureQueueTick',
      )
      return 'skipped'
    }
    const issue = captureIssue(error)
    if (retainedImages && issue.category === 'missing-media') {
      issue.category = 'incomplete'
      issue.reason = `${retainedImages} previously saved uncropped image(s) validated; remaining carousel images still need browser review.`
    }
    if (
      issue.category === 'missing-media' &&
      /\/(reels?|tv)\//.test(current.canonicalUrl)
    )
      issue.recovery = 'video'
    const blocking = stopsQueue(issue.category)
    trace.outcome = blocking ? 'blocked' : 'skipped'
    record(
      'capture',
      trace.outcome,
      'capture-worker.server.ts:captureQueueTick',
      { category: issue.category, reason: issue.reason },
    )
    // Durable report first. If this fails, the item remains awaiting capture and
    // the worker exits: no later item can silently erase a local persistence failure.
    await db
      .update(captureJobItems)
      .set({ issue })
      .where(
        and(
          eq(captureJobItems.jobId, current.jobId),
          eq(captureJobItems.itemId, current.itemId),
        ),
      )
    if (blocking) {
      await mutateCaptureQueue(db, 'queue-block', {
        reason: 'Capture failed',
        detail: issue.reason,
        category: issue.category,
      })
      return 'blocked'
    }
    await mutateCaptureQueue(
      db,
      'queue-finish-post',
      {
        jobId: current.jobId,
        itemId: current.itemId,
        outcome: 'skipped',
        issue,
      },
      new Date(),
    )
    return 'skipped'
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
        throw new Error(
          'Capture debug log could not be saved; worker must stop for local review.',
        )
      }
    }
  }
}
