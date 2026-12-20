import { imageDimensions } from './image-dimensions.server'
import { requireFeature, FeatureDisabled } from '../settings/features.server'
import { classifyBrowserMedia } from '../../domain/media/classification'
import { supersedePreviews } from './asset-visibility.server'
import { createHash } from 'node:crypto'
import { asc, eq, sql, and, isNull } from 'drizzle-orm'
import { z } from 'zod'
import type { getDb } from '../../db/client.server'
import { archivedAssets, savedItems } from '../../db/schema'
import { hasOwnerSession } from '../auth/library-http.server'
import {
  MAX_ASSETS,
  MAX_CAPTURE_BYTES,
  MAX_FILE_BYTES,
  mediaType,
} from '../../domain/media/files'
import { parseBrowserSourceInfo } from '../../domain/media/source-info'
import type { MediaStore } from './storage.server'
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
class InputError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
async function limitedForm(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('multipart/form-data;'))
    throw new InputError('Choose media files.', 415)
  const reader = request.body?.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  const deadline = Date.now() + 120000
  if (reader)
    while (true) {
      const remaining = deadline - Date.now()
      if (remaining <= 0) {
        await reader.cancel()
        throw new InputError('Upload timed out.', 408)
      }
      let timer: ReturnType<typeof setTimeout> | undefined
      const part = await Promise.race([
        reader.read(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            void reader.cancel()
            reject(new InputError('Upload timed out.', 408))
          }, remaining)
        }),
      ]).finally(() => clearTimeout(timer))
      if (part.done) break
      size += part.value.byteLength
      if (size > MAX_CAPTURE_BYTES + 65536) {
        await reader.cancel()
        throw new InputError('Capture exceeds 128 MiB.', 413)
      }
      chunks.push(part.value)
    }
  try {
    return await new Response(Buffer.concat(chunks), {
      headers: { 'content-type': request.headers.get('content-type')! },
    }).formData()
  } catch {
    throw new InputError('Invalid media upload.')
  }
}
export async function handleMedia(
  request: Request,
  database: ReturnType<typeof getDb>,
  getStore: () => MediaStore,
  pairedItemId?: string,
) {
  try {
    const params = new URL(request.url).searchParams
    const paired =
      request.method === 'POST' &&
      pairedItemId &&
      params.get('item') === pairedItemId
    if (!paired && !(await hasOwnerSession(request, database)))
      return json({ error: 'Sign in to continue.' }, 401)
    if (request.method === 'POST') await requireFeature(database, 'uploads')
    if (request.method === 'GET') {
      if (params.has('asset')) {
        const id = z.uuid().parse(params.get('asset'))
        const [asset] = await database
          .select()
          .from(archivedAssets)
          .where(
            and(
              eq(archivedAssets.id, id),
              params.get('includeDisabled') === '1'
                ? undefined
                : isNull(archivedAssets.disabledAt),
            ),
          )
          .limit(1)
        if (!asset) return json({ error: 'Media not found.' }, 404)
        const range = request.headers.get('range') || undefined
        if (range && !/^bytes=\d*-\d*$/.test(range))
          return json({ error: 'Unsupported range.' }, 416)
        const data = await getStore().get(asset.bucket, asset.objectKey, range)
        return new Response(data.body, {
          status: data.range ? 206 : 200,
          headers: {
            'Content-Type': asset.mimeType,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
            'Content-Disposition': 'inline',
            'Accept-Ranges': 'bytes',
            ...(data.length !== undefined
              ? { 'Content-Length': String(data.length) }
              : {}),
            ...(data.range ? { 'Content-Range': data.range } : {}),
          },
        })
      }
      const itemId = z.uuid().parse(params.get('item'))
      const [item] = await database
        .select({ status: savedItems.archiveStatus })
        .from(savedItems)
        .where(eq(savedItems.id, itemId))
      if (!item) return json({ error: 'Link not found.' }, 404)
      const assets = await database
        .select({
          id: archivedAssets.id,
          mimeType: archivedAssets.mimeType,
          position: archivedAssets.position,
          role: archivedAssets.role,
          disabledAt: archivedAssets.disabledAt,
          disabledReason: archivedAssets.disabledReason,
          byteSize: archivedAssets.byteSize,
          width: archivedAssets.width,
          height: archivedAssets.height,
          altText: archivedAssets.altText,
          workflow: archivedAssets.workflow,
        })
        .from(archivedAssets)
        .where(
          and(
            eq(archivedAssets.itemId, itemId),
            params.get('includeDisabled') === '1'
              ? undefined
              : isNull(archivedAssets.disabledAt),
          ),
        )
        .orderBy(asc(archivedAssets.position), asc(archivedAssets.id))
      return json({ ...item, assets })
    }
    if (
      !paired &&
      request.headers.get('origin') !== new URL(request.url).origin
    )
      return json({ error: 'Request origin rejected.' }, 403)
    const itemId = z.uuid().parse(params.get('item'))
    const store = getStore()
    return await database.transaction(async (tx) => {
      const lock = await tx.execute(
        sql`select pg_try_advisory_xact_lock(741920) as acquired`,
      )
      if (!lock.rows[0]?.acquired)
        return json(
          { error: 'Another post is being captured. Wait for it to finish.' },
          409,
        )
      const [item] = await tx
        .select()
        .from(savedItems)
        .where(eq(savedItems.id, itemId))
      if (!item || item.deletedAt)
        return json({ error: 'Link not found.' }, 404)
      const form = await limitedForm(request)
      const files = form.getAll('files')
      if (
        !files.length ||
        files.length > MAX_ASSETS ||
        files.some((f) => typeof f === 'string')
      )
        throw new InputError('Choose 1–20 media files.')
      let sourceInfo: ReturnType<typeof parseBrowserSourceInfo> | undefined
      const rawInfo = form.get('sourceInfo')
      if (rawInfo) {
        try {
          if (typeof rawInfo !== 'string' || rawInfo.length > 30000)
            throw new Error('Invalid captured details.')
          sourceInfo = parseBrowserSourceInfo(
            JSON.parse(rawInfo),
            item.canonicalUrl,
          )
        } catch {
          throw new InputError(
            'Captured details are invalid or belong to another Instagram post.',
          )
        }
      }
      if (
        paired &&
        (sourceInfo?.method !== 'browser-cdn' || !sourceInfo.assets?.length)
      )
        throw new InputError('Browser helper requires CDN capture details.')
      if (sourceInfo?.assets && sourceInfo.assets.length !== files.length)
        throw new InputError(
          'Source image details must match the selected files.',
        )
      const expectedRaw = form.get('expectedCount')
      const expectedCount = expectedRaw
        ? z.coerce.number().int().min(1).max(MAX_ASSETS).parse(expectedRaw)
        : null
      let total = 0
      const entries = []
      for (const file of files as File[]) {
        if (file.size <= 0 || file.size > MAX_FILE_BYTES)
          throw new InputError(
            'Each file must be between 1 byte and 64 MiB.',
            413,
          )
        total += file.size
        if (total > MAX_CAPTURE_BYTES)
          throw new InputError('Capture exceeds 128 MiB.', 413)
        const bytes = new Uint8Array(await file.arrayBuffer())
        let mime: string
        try {
          mime = mediaType(bytes)
        } catch (e) {
          throw new InputError((e as Error).message)
        }
        entries.push({
          bytes,
          mime,
          dimensions: await imageDimensions(bytes, mime),
          hash: createHash('sha256').update(bytes).digest('hex'),
        })
      }
      if (
        sourceInfo?.method === 'recorded-playback' &&
        entries.some((e) => !e.mime.startsWith('video/'))
      )
        throw new InputError('Recorded playback must contain a video file.')
      if (
        sourceInfo?.method === 'browser-cdn' &&
        entries.some((e) => !e.mime.startsWith('image/'))
      )
        throw new InputError('CDN image capture accepts images only.')
      const existing = await tx
        .select()
        .from(archivedAssets)
        .where(eq(archivedAssets.itemId, itemId))
      const hashes = new Set(existing.map((a) => a.sha256))
      const distinct = new Set([...hashes, ...entries.map((e) => e.hash)]).size
      if (
        distinct > MAX_ASSETS ||
        (expectedCount !== null && expectedCount < distinct)
      )
        throw new InputError(
          'The expected count must include all distinct attached files, up to 20.',
        )
      let position = Math.max(-1, ...existing.map((a) => a.position)) + 1
      let refreshed = 0
      let saved = 0,
        duplicate = 0,
        failed = 0
      for (const [index, entry] of entries.entries()) {
        if (hashes.has(entry.hash)) {
          if (entry.dimensions.width)
            await tx
              .update(archivedAssets)
              .set(entry.dimensions)
              .where(
                and(
                  eq(archivedAssets.itemId, itemId),
                  eq(archivedAssets.sha256, entry.hash),
                ),
              )
          if (sourceInfo?.method === 'browser-cdn' && sourceInfo.forceRefresh) {
            const old = existing.find((a) => a.sha256 === entry.hash)
            try {
              await store.put(
                old?.objectKey ?? `items/${itemId}/${entry.hash}`,
                entry.bytes,
                entry.mime,
              )
              refreshed++
            } catch {
              failed++
              continue
            }
          }
          if (sourceInfo?.method === 'browser-cdn')
            await tx
              .update(archivedAssets)
              .set({
                role: 'source-image',
                disabledAt: sql`case when disabled_reason='superseded-preview' then null else disabled_at end`,
                disabledReason: sql`case when disabled_reason='superseded-preview' then null else disabled_reason end`,
                originalUrl: sourceInfo.assets?.[index]?.url,
              })
              .where(
                and(
                  eq(archivedAssets.itemId, itemId),
                  eq(archivedAssets.sha256, entry.hash),
                ),
              )
          duplicate++
          continue
        }
        const key = `items/${itemId}/${entry.hash}`
        try {
          await store.put(key, entry.bytes, entry.mime)
        } catch {
          failed++
          continue
        }
        // A database failure aborts the transaction. Deterministic keys make retries safe.
        await tx.insert(archivedAssets).values({
          itemId,
          bucket: store.bucket,
          objectKey: key,
          originalUrl: sourceInfo?.assets?.[index]?.url,
          role:
            sourceInfo?.method === 'recorded-playback'
              ? 'recorded-playback'
              : sourceInfo?.method === 'browser-cdn'
                ? 'source-image'
                : sourceInfo && entry.mime.startsWith('image/')
                  ? 'preview'
                  : 'original',
          mimeType: entry.mime,
          byteSize: entry.bytes.byteLength,
          ...entry.dimensions,
          sha256: entry.hash,
          position: position++,
        })
        hashes.add(entry.hash)
        saved++
      }
      await supersedePreviews(tx, itemId)
      const status = sourceInfo
        ? hashes.size
          ? 'partial'
          : 'failed'
        : failed
          ? hashes.size
            ? 'partial'
            : 'failed'
          : expectedCount !== null && hashes.size === expectedCount
            ? 'archived'
            : item.archiveStatus === 'archived' && saved === 0
              ? 'archived'
              : 'partial'
      await tx
        .update(savedItems)
        .set({
          archiveStatus: status,
          ...(sourceInfo
            ? {
                source: 'instagram',
                sourceId: sourceInfo.sourceId,
                creator: sourceInfo.creator || item.creator,
                caption: sourceInfo.caption || item.caption,
                title:
                  item.title || sourceInfo.caption.split('\n')[0].slice(0, 500),
                contentType:
                  sourceInfo.method === 'recorded-playback' ||
                  /\/(reels?|tv)\//.test(sourceInfo.url) ||
                  sourceInfo.assets?.some((a) => a.kind === 'video-cover')
                    ? 'video'
                    : entries.some((e) => e.mime.startsWith('video/'))
                      ? 'video'
                      : 'image',
                sourceMetadata: {
                  ...item.sourceMetadata,
                  mediaClassification:
                    sourceInfo.method === 'recorded-playback' &&
                    ['image-only', 'video-only', 'mixed'].includes(
                      String(item.sourceMetadata?.mediaClassification),
                    )
                      ? item.sourceMetadata.mediaClassification === 'image-only'
                        ? 'mixed'
                        : item.sourceMetadata.mediaClassification
                      : classifyBrowserMedia(sourceInfo),
                  sourceUrl: sourceInfo.url,
                  browserCapture: {
                    capturedAt: sourceInfo.capturedAt,
                    method: sourceInfo.method,
                    forceRefresh: sourceInfo.forceRefresh,
                    completeness: sourceInfo.completeness,
                    restriction: sourceInfo.restriction,
                    assets: sourceInfo.assets,
                    visitedSlides: sourceInfo.visitedSlides,
                    reachedEnd: sourceInfo.reachedEnd,
                  },
                },
              }
            : {}),
        })
        .where(eq(savedItems.id, itemId))
      const [visibleCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(archivedAssets)
        .where(
          and(
            eq(archivedAssets.itemId, itemId),
            isNull(archivedAssets.disabledAt),
          ),
        )
      return json({
        saved,
        refreshed,
        duplicate,
        failed,
        status,
        assetCount: visibleCount.count,
      })
    })
  } catch (e) {
    if (e instanceof FeatureDisabled) return json({ error: e.message }, 403)
    if (e instanceof InputError) return json({ error: e.message }, e.status)
    if (e instanceof z.ZodError)
      return json({ error: 'Invalid item or expected media count.' }, 400)
    if (
      e &&
      typeof e === 'object' &&
      '$metadata' in e &&
      (e.$metadata as { httpStatusCode?: number }).httpStatusCode === 416
    )
      return json({ error: 'Range not satisfiable.' }, 416)
    console.error('Media request failed')
    return json(
      {
        error:
          'Media storage unavailable. Retry this selection; existing media is retained.',
      },
      503,
    )
  }
}
