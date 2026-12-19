import { determineRetrieval } from '../../domain/media/retrieval'
import { readFile } from 'node:fs/promises'
import { randomInt } from 'node:crypto'
import { captureTiming } from '../../domain/media/capture-timing'
import { setTimeout as delay } from 'node:timers/promises'
import type { Page } from 'playwright'
import { CaptureStopped } from '../../domain/media/capture-issue'
import { walkCarousel, type CarouselSlide } from '../../domain/media/carousel'
import { isUncroppedInstagramMediaUrl } from '../../domain/media/source-info'
import type { TraceRecorder } from '../../domain/media/capture-trace'
import { parsePublicPost } from './public-instagram.server'
import { recordPlayback, type RecordedFile } from './record-playback.server'
import { MAX_CAPTURE_BYTES, MAX_FILE_BYTES } from '../../domain/media/files'

type DomSnapshot = {
  postUrl: string
  restriction: boolean
  caption?: string
  creator?: string
  videoControlPresent?: boolean
  videoPlaying?: boolean
  signature: string
  slideKey: number | null
  hasNext: boolean
  hasPrevious: boolean
  videoPresent: boolean
  videoEnded?: boolean
  image: {
    src: string | null
    srcset: string
    currentSrc?: string
    kind: 'image' | 'video-cover'
  } | null
}
type DomApi = {
  snapshot: () => DomSnapshot
  activate: () => string | null
  step: (direction: 'next' | 'previous') => void
}
const identity = (value: string) => {
  try {
    const u = new URL(value)
    return u.origin + u.pathname
  } catch {
    return ''
  }
}
const CODE = 'rendered-carousel.server.ts:readRenderedCarousel'

export async function installPostDom(page: Page) {
  const source = await readFile(
    new URL('../../../extensions/instagram-capture/dom.js', import.meta.url),
    'utf8',
  )
  await page.evaluate(source)
}
export async function activePostMedia(page: Page) {
  try {
    return await page.evaluate(() =>
      (
        globalThis as unknown as { personalLibraryCapture: DomApi }
      ).personalLibraryCapture.snapshot(),
    )
  } catch {
    return undefined
  }
}

export async function activatePostMedia(page: Page) {
  try {
    return await page.evaluate(() =>
      (
        globalThis as unknown as { personalLibraryCapture: DomApi }
      ).personalLibraryCapture.activate(),
    )
  } catch {
    return null
  }
}

export async function readRenderedCarousel(
  page: Page,
  post: ReturnType<typeof parsePublicPost>,
  url: string,
  signal: AbortSignal,
  check: () => void,
  trace?: TraceRecorder,
  options: {
    recordVideos?: boolean
    stepTimeoutMs?: number
    walkTimeoutMs?: number
    navigationPause?: (
      milliseconds: number,
      signal: AbortSignal,
    ) => Promise<void>
  } = {},
) {
  await installPostDom(page)
  const deadline =
    Date.now() +
    Math.min(
      captureTiming.walkTimeoutMs,
      options.walkTimeoutMs ?? captureTiming.walkTimeoutMs,
    )
  const recordedFiles: RecordedFile[] = []
  const recordings: {
    slide: number
    duration?: number
    audio?: boolean
    reason?: string
  }[] = []
  const known = new Map(
    post.urls
      .filter(isUncroppedInstagramMediaUrl)
      .map((value) => [identity(value), value]),
  )
  const checkState = () => {
    check()
    signal.throwIfAborted()
    if (Date.now() >= deadline)
      throw new CaptureStopped(
        'Carousel traversal reached its time limit; collected images are retained.',
        'incomplete',
      )
  }
  const snapshot = async (previous?: CarouselSlide) => {
    const until = Math.min(
      deadline,
      Date.now() +
        Math.min(
          captureTiming.slideTimeoutMs,
          options.stepTimeoutMs ?? captureTiming.slideTimeoutMs,
        ),
    )
    let last: CarouselSlide | undefined
    let stableKey = ''
    let stableSince = 0
    while (true) {
      checkState()
      // Lazy slides may introduce new full renditions only after clicking Next.
      const html = await page.content()
      if (Buffer.byteLength(html) > 3 * 1024 * 1024)
        throw new CaptureStopped(
          'Rendered post exceeds the capture size limit.',
          'source-unavailable',
        )
      try {
        const current = parsePublicPost(html, url, undefined, true)
        for (const link of current.urls.filter(isUncroppedInstagramMediaUrl))
          known.set(identity(link), link)
      } catch (error) {
        if (
          !(error instanceof CaptureStopped) ||
          error.category !== 'missing-media'
        )
          throw error
      }
      try {
        const raw = await page.evaluate(() =>
          (
            globalThis as unknown as { personalLibraryCapture: DomApi }
          ).personalLibraryCapture.snapshot(),
        )
        checkState()
        if (raw.restriction)
          throw new CaptureStopped(
            'Instagram shows an access restriction during carousel navigation.',
            'restriction',
          )
        const refs = raw.image
          ? [
              ...raw.image.srcset
                .split(',')
                .map((part) => {
                  const [value, width] = part.trim().split(/\s+/)
                  return { value, width: parseFloat(width) || 0 }
                })
                .sort((a, b) => b.width - a.width)
                .map((x) => x.value),
              raw.image.src || '',
              raw.image.currentSrc || '',
            ].filter(Boolean)
          : []
        const direct = refs.find(isUncroppedInstagramMediaUrl)
        const selected =
          direct ||
          refs.map((value) => known.get(identity(value))).find(Boolean)
        const key = JSON.stringify([
          raw.slideKey,
          raw.videoPresent,
          [...new Set(refs.map(identity))],
        ])
        last = {
          key,
          hasNext: raw.hasNext,
          hasPrevious: raw.hasPrevious,
          videoPresent: raw.videoPresent,
          videoEnded: raw.videoEnded,
          asset: selected
            ? {
                url: selected,
                kind: raw.videoPresent ? 'video-cover' : 'image',
              }
            : null,
        }
        const stateKey = JSON.stringify([
          key,
          raw.hasNext,
          raw.hasPrevious,
          selected ?? null,
        ])
        if (stableKey !== stateKey) {
          stableKey = stateKey
          stableSince = Date.now()
        }
        const changed = !previous || key !== previous.key
        // End controls can settle after the image itself. Give their absence
        // a longer confirmation window before treating a slide as terminal.
        const settled =
          Date.now() - stableSince >=
          (raw.hasNext
            ? captureTiming.imageStableMs
            : captureTiming.terminalStableMs)
        const expectMore =
          (post.metadata.carouselSlideCount ?? 0) > captured.length + 1
        if (
          changed &&
          (last.asset || raw.videoPresent) &&
          settled &&
          (raw.hasNext || !expectMore)
        )
          return last
      } catch (error) {
        if (error instanceof CaptureStopped) throw error
      }
      if (Date.now() >= until) {
        if (last) return last
        throw new CaptureStopped(
          'The active carousel slide could not be read.',
          'incomplete',
        )
      }
      await delay(captureTiming.pollMs, undefined, { signal })
    }
  }
  let collected: Awaited<ReturnType<typeof walkCarousel>> | undefined
  // Keep already-read slide links if a normal DOM timeout ends the walk.
  const captured: CarouselSlide[] = []
  try {
    collected = await walkCarousel(
      {
        snapshot: async (previous) => {
          const slide = await snapshot(previous)
          return slide
        },
        visit: async (slide, position) => {
          captured.push(slide)
          if (!options.recordVideos || !slide.videoPresent) return
          checkState()
          const result = await recordPlayback(
            page,
            url,
            signal,
            async () => {
              checkState()
              const active = await activePostMedia(page)
              if (active?.restriction)
                throw new CaptureStopped(
                  'Instagram shows an access restriction during recording.',
                  'restriction',
                )
            },
            deadline,
            trace,
            Math.min(
              MAX_FILE_BYTES,
              MAX_CAPTURE_BYTES -
                recordedFiles.reduce((sum, file) => sum + file.bytes.length, 0),
            ),
          )
          recordings.push({
            slide: position,
            duration: result.duration,
            audio: result.audio,
            reason: result.reason,
          })
          if (result.file) recordedFiles.push(result.file)
          // Playback may reveal terminal controls. Re-read without advancing.
          const raw = await activePostMedia(page)
          if (raw)
            return {
              ...slide,
              videoEnded: raw.videoEnded,
              hasNext: raw.hasNext,
              hasPrevious: raw.hasPrevious,
            }
        },
        check: checkState,
        step: async (direction) => {
          checkState()
          trace?.('carousel', 'navigate', CODE, { direction })
          try {
            const restricted = await page.evaluate((d) => {
              const api = (
                globalThis as unknown as { personalLibraryCapture: DomApi }
              ).personalLibraryCapture
              if (api.snapshot().restriction) return true
              api.step(d)
              return false
            }, direction)
            if (restricted)
              throw new CaptureStopped(
                'Instagram shows an access restriction during carousel navigation.',
                'restriction',
              )
          } catch (error) {
            checkState()
            if (error instanceof CaptureStopped) throw error
            if (page.isClosed()) throw error
            throw new CaptureStopped(
              'Carousel control disappeared; collected images are retained.',
              'incomplete',
            )
          }
          const milliseconds = randomInt(
            captureTiming.navigationMinMs,
            captureTiming.navigationMaxMs + 1,
          )
          trace?.('carousel', 'pause', CODE, { milliseconds })
          if (options.navigationPause)
            await options.navigationPause(milliseconds, signal)
          else await delay(milliseconds, undefined, { signal })
          checkState()
        },
      },
      post.metadata.carouselSlideCount ?? (/\/(reels?|tv)\//.test(url) ? 1 : 0),
    )
  } catch (error) {
    if (
      !(error instanceof CaptureStopped) ||
      !['incomplete', 'missing-media'].includes(error.category)
    )
      throw error
    collected = {
      assets: captured.flatMap((slide, index) =>
        slide.asset ? [{ ...slide.asset, slide: index }] : [],
      ),
      carousel: captured.some((slide) => slide.hasNext || slide.hasPrevious),
      videoSlides: captured.flatMap((slide, index) =>
        slide.videoPresent ? [index] : [],
      ),
      imageSlides: captured.flatMap((slide, index) =>
        !slide.videoPresent && slide.asset ? [index] : [],
      ),
      visitedSlides: captured.length,
      reachedEnd: false,
      reason: error.message,
    }
  }
  const assets = collected.assets
  const reel = /\/(reels?|tv)\//.test(url)
  const hasVideo =
    collected.videoSlides.length > 0 || reel || post.contentType === 'video'
  const hasImage =
    (!reel || collected.carousel) && collected.imageSlides.length > 0
  const retrieval = determineRetrieval({
    imageSlides: collected.imageSlides,
    carousel: collected.carousel,
    videoSlides: collected.videoSlides,
    visitedSlides: collected.visitedSlides,
    expectedSlides: post.metadata.carouselSlideCount ?? 0,
    knownVideo: hasVideo,
    reel,
    reachedEnd: collected.reachedEnd,
  })
  trace?.('retrieval', 'classified', CODE, {
    objectType: retrieval.objectType,
    imageMethod: retrieval.imageMethod,
    videoMethod: retrieval.videoMethod,
    videoSlides: collected.videoSlides.length,
    imageSlides: collected.imageSlides.length,
    carousel: Boolean(retrieval.traverseCarousel),
  })
  const visitedUrls = assets.map((asset) => asset.url)
  const remaining = post.urls.filter(
    (link) => !visitedUrls.some((value) => identity(value) === identity(link)),
  )
  const urls = [
    ...new Map(
      [
        ...visitedUrls,
        ...(collected.reachedEnd
          ? remaining.filter(
              (link) =>
                post.metadata.videoUrls?.includes(link) ||
                (reel && !visitedUrls.length),
            )
          : remaining),
      ].map((link) => [identity(link), link]),
    ).values(),
  ]
  if (!urls.length && !hasVideo)
    throw new CaptureStopped(
      collected.reason || 'No carousel image could be collected.',
      'missing-media',
    )
  trace?.('carousel', collected.reachedEnd ? 'completed' : 'incomplete', CODE, {
    visitedSlides: collected.visitedSlides,
    images: assets.length,
    reason: collected.reason,
  })
  return {
    ...post,
    recordedFiles,
    recordingIssue: recordings.find((recording) => recording.reason)?.reason,
    urls,
    contentType: hasVideo ? (hasImage ? 'mixed' : 'video') : post.contentType,
    metadata: {
      ...post.metadata,
      missingImages: collected.reachedEnd ? 0 : post.metadata.missingImages,
      carouselNeedsBrowser: !collected.reachedEnd,
      carouselWalk: collected,
      retrieval,
      ...(options.recordVideos && recordings.length
        ? {
            playbackRecording: {
              method: 'recorded-playback',
              automatic: true,
              complete: recordings.every((recording) => !recording.reason),
              recordings,
            },
          }
        : {}),
      mediaClassification: hasVideo
        ? hasImage
          ? 'mixed'
          : 'video-only'
        : collected.reachedEnd
          ? 'image-only'
          : post.metadata.mediaClassification,
    },
  }
}
