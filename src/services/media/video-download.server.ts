import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { getDb } from '../../db/client.server'
import { archivedAssets, savedItems } from '../../db/schema'
import type { MediaStore } from './storage.server'
import {
  createCaptureBrowser,
  type CaptureBrowser,
} from './capture-profile.server'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { postVideoLinks } from '../../domain/media/video-links'
import { isInstagramMediaUrl } from '../../domain/media/source-info'
import {
  MAX_FILE_BYTES,
  MAX_CAPTURE_BYTES,
  mediaType,
} from '../../domain/media/files'
import {
  allowedRenderRequest,
  renderedPostSnapshot,
} from './rendered-instagram.server'
import { CaptureStopped, instagramPostId } from './public-instagram.server'
const run = promisify(execFile)

export class PublishedVideoUnavailable extends CaptureStopped {
  constructor() {
    super('No complete video file is exposed for this post.', 'video-needed')
  }
}

export async function downloadPostVideos(
  url: string,
  options: {
    createSession?: () => Promise<CaptureBrowser>
    fetcher?: typeof fetch
  } = {},
) {
  const code = instagramPostId(url)
  const session = await (options.createSession?.() ?? createCaptureBrowser())
  const context = session.context
  let links: ReturnType<typeof postVideoLinks> = []
  try {
    const page = await context.newPage()
    context.on('page', (popup) => {
      if (popup !== page) void popup.close()
    })
    await context.route('**/*', (route) => {
      const r = route.request()
      const navigation = r.isNavigationRequest()
      return !allowedRenderRequest(r.url(), url, navigation) ||
        (navigation && r.frame() !== page.mainFrame()) ||
        ['media', 'font'].includes(r.resourceType())
        ? route.abort()
        : route.fallback()
    })
    const response = await page.goto(url, { waitUntil: 'load', timeout: 30000 })
    if (!response?.ok()) {
      const status = response?.status()
      if (status && [401, 403, 429].includes(status))
        throw new CaptureStopped(
          'Instagram restricted access to the post.',
          'restriction',
        )
      if (status && [404, 410].includes(status))
        throw new CaptureStopped(
          'The Instagram post is no longer available.',
          'source-deleted',
        )
      throw new CaptureStopped(
        'The Instagram post could not be loaded.',
        'source-unavailable',
      )
    }
    for (let attempt = 0; attempt < 30; attempt++) {
      links = postVideoLinks(
        await page.locator('script[type="application/json"]').allTextContents(),
        code,
      )
      if (links.length) break
      await delay(1000)
    }
    // Verify canonical identity and the existing access/deleted-source policy.
    renderedPostSnapshot(await page.content(), url, undefined, true)
    if (!links.length) throw new PublishedVideoUnavailable()
  } finally {
    await session.close()
  }
  const directory = await mkdtemp(join(tmpdir(), 'instagram-video-'))
  const files = []
  let total = 0
  try {
    for (const link of links) {
      if (files.length) await delay(1000)
      if (!isInstagramMediaUrl(link.url)) throw new Error('Invalid video host.')
      const response = await (options.fetcher ?? fetch)(link.url, {
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(120000),
      })
      if (response.status !== 200 || response.headers.has('content-range')) {
        await response.body?.cancel()
        if ([401, 403, 429].includes(response.status))
          throw new CaptureStopped(
            'Instagram restricted access to the video.',
            'restriction',
          )
        throw new CaptureStopped(
          'The published video file is unavailable or incomplete.',
          'video-needed',
        )
      }
      const reader = response.body?.getReader()
      if (!reader) throw new Error('Video returned no bytes.')
      const chunks: Uint8Array[] = []
      let size = 0
      for (;;) {
        const part = await reader.read()
        if (part.done) break
        size += part.value.byteLength
        total += part.value.byteLength
        if (size > MAX_FILE_BYTES || total > MAX_CAPTURE_BYTES) {
          await reader.cancel()
          throw new Error(
            'Video exceeds the 64 MiB file or 128 MiB post limit.',
          )
        }
        chunks.push(part.value)
      }
      const bytes = Buffer.concat(chunks)
      const mime = mediaType(bytes)
      if (!mime.startsWith('video/'))
        throw new Error('Source did not return video bytes.')
      const path = join(directory, `${link.slide}.mp4`)
      await writeFile(path, bytes, { mode: 0o600 })
      const probe = await run(
        'ffprobe',
        ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path],
        { timeout: 30000 },
      )
      const data = JSON.parse(probe.stdout)
      const video = data.streams.find(
        (s: { codec_type: string }) => s.codec_type === 'video',
      )
      if (!video?.width || !video.height || !(Number(data.format.duration) > 0))
        throw new Error(
          'Downloaded file has no playable video track or duration.',
        )
      if (
        link.hasAudio &&
        !data.streams.some(
          (s: { codec_type: string }) => s.codec_type === 'audio',
        )
      )
        throw new Error(
          'The source has audio but the downloaded file has no audio track.',
        )
      await run(
        'ffmpeg',
        ['-v', 'error', '-xerror', '-i', path, '-f', 'null', '-'],
        { timeout: 120000 },
      )
      files.push({
        ...link,
        bytes,
        mime,
        width: video.width as number,
        height: video.height as number,
        duration: Number(data.format.duration),
      })
    }
    return files
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

type VideoTransaction = Parameters<
  Parameters<ReturnType<typeof getDb>['transaction']>[0]
>[0]

export async function archiveMissingPostVideos(
  tx: VideoTransaction,
  store: MediaStore,
  item: typeof savedItems.$inferSelect,
  existing: (typeof archivedAssets.$inferSelect)[],
  download = downloadPostVideos,
) {
  if (
    existing.some(
      (asset) => !asset.disabledAt && asset.mimeType.startsWith('video/'),
    )
  )
    return { itemId: item.id, skipped: true } as const
  const files = await download(item.originalUrl)

  const hashes = new Set(existing.map((asset) => asset.sha256))
  const newFiles = files.filter((file) => {
    const hash = createHash('sha256').update(file.bytes).digest('hex')
    if (hashes.has(hash)) return false
    hashes.add(hash)
    return true
  })
  if (!newFiles.length)
    throw new CaptureStopped(
      'The exposed video is already attached but disabled.',
      'video-needed',
    )
  if (existing.length + newFiles.length > 20)
    throw new CaptureStopped('Post exceeds 20 attached assets.', 'video-needed')
  let position = Math.max(-1, ...existing.map((a) => a.position)) + 1
  for (const file of newFiles) {
    const hash = createHash('sha256').update(file.bytes).digest('hex')
    const key = `items/${item.id}/${hash}`
    await store.put(key, file.bytes, file.mime)
    // Read back stored bytes before recording a successful attachment.
    const stored = await store.get(store.bucket, key)
    const bytes = Buffer.from(await new Response(stored.body).arrayBuffer())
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
        ...item.sourceMetadata,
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
    saved: newFiles.length,
    bytes: newFiles.reduce((s, f) => s + f.bytes.length, 0),
  }
}
