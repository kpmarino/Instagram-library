import { chromium } from 'playwright'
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
import { instagramPostId } from './public-instagram.server'
const run = promisify(execFile)

export async function downloadPostVideos(url: string) {
  const code = instagramPostId(url)
  const browser = await chromium.launch({
    channel: process.env.CAPTURE_BROWSER_CHANNEL || 'chrome',
    headless: true,
    chromiumSandbox: true,
  })
  let links: ReturnType<typeof postVideoLinks> = []
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' })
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
        : route.continue()
    })
    const response = await page.goto(url, { waitUntil: 'load', timeout: 30000 })
    if (!response?.ok())
      throw new Error(`Post returned HTTP ${response?.status()}.`)
    for (let attempt = 0; attempt < 30; attempt++) {
      links = postVideoLinks(
        await page.locator('script[type="application/json"]').allTextContents(),
        code,
      )
      if (links.length) break
      await delay(1000)
    }
    // Verify canonical identity and the existing access/deleted-source policy.
    renderedPostSnapshot(await page.content(), url, undefined, links.length > 0)
    if (!links.length)
      throw new Error('No complete video file is exposed for this post.')
  } finally {
    await browser.close()
  }
  const directory = await mkdtemp(join(tmpdir(), 'instagram-video-'))
  const files = []
  let total = 0
  try {
    for (const link of links) {
      if (files.length) await delay(1000)
      if (!isInstagramMediaUrl(link.url)) throw new Error('Invalid video host.')
      const response = await fetch(link.url, {
        redirect: 'error',
        credentials: 'omit',
        cache: 'no-store',
        signal: AbortSignal.timeout(120000),
      })
      if (response.status !== 200 || response.headers.has('content-range')) {
        await response.body?.cancel()
        throw new Error(
          `Video returned HTTP ${response.status} or partial content.`,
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
