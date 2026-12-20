import { captureTiming } from '../../domain/media/capture-timing'
import { chromium, type Browser, type BrowserContext } from 'playwright'
import { load } from 'cheerio'
import {
  readRenderedCarousel,
  installPostDom,
  activePostMedia,
  activatePostMedia,
} from './rendered-carousel.server'
import { setTimeout as delay } from 'node:timers/promises'
import { CaptureStopped } from '../../domain/media/capture-issue'
import {
  traceUrl,
  traceBrowserMessage,
  type TraceRecorder,
} from '../../domain/media/capture-trace'
import {
  instagramPostId,
  parsePublicPost,
  downloadPostMedia,
} from './public-instagram.server'

const CODE = 'rendered-instagram.server.ts:renderInstagramPost'
const MAX_HTML_BYTES = 3 * 1024 * 1024
const RENDER_TIMEOUT_MS = 30000

export function allowedRenderRequest(
  value: string,
  postUrl: string,
  navigation: boolean,
) {
  try {
    const u = new URL(value)
    if (u.protocol !== 'https:' || u.username || u.password || u.port)
      return false
    if (navigation) return instagramPostId(value) === instagramPostId(postUrl)
    return ['instagram.com', 'cdninstagram.com', 'fbcdn.net'].some(
      (host) => u.hostname === host || u.hostname.endsWith(`.${host}`),
    )
  } catch {
    return false
  }
}

// Require the actual post media tree, not merely a usable OG card in the shell.
export function renderedPostSnapshot(
  html: string,
  url: string,
  trace?: TraceRecorder,
  activeVideo = false,
  details?: { caption?: string; creator?: string },
) {
  if (Buffer.byteLength(html) > MAX_HTML_BYTES)
    throw new CaptureStopped(
      'Rendered post exceeds the capture size limit.',
      'source-unavailable',
    )
  const $ = load(html)
  let post: ReturnType<typeof parsePublicPost>
  try {
    post = parsePublicPost(html, url, trace, true, activeVideo)
  } catch (error) {
    if (
      error instanceof CaptureStopped &&
      error.message.startsWith('Public post identity') &&
      !$('meta[property="og:url"]').attr('content')
    )
      throw new CaptureStopped(
        'Waiting for rendered post identity.',
        'missing-media',
      )
    throw error
  }
  const identities = new Set(
    post.urls.map((value) => {
      const u = new URL(value)
      return u.origin + u.pathname
    }),
  )
  const ready = $('article img, main img, article video, main video')
    .toArray()
    .some((el) => {
      const image = $(el)
      if (
        /profile picture/i.test(image.attr('alt') || '') ||
        image.closest('a').length
      )
        return false
      return [
        image.attr('src'),
        image.attr('poster'),
        ...(image.attr('srcset') || '')
          .split(',')
          .map((part) => part.trim().split(/\s+/)[0]),
      ].some((value) => {
        if (!value) return false
        try {
          const u = new URL(value)
          return identities.has(u.origin + u.pathname)
        } catch {
          return false
        }
      })
    })
  if (!ready && !activeVideo)
    throw new CaptureStopped(
      'Waiting for rendered post media.',
      'missing-media',
    )
  if (details?.caption?.trim()) {
    post.caption = details.caption.trim().slice(0, 20000)
    post.title = post.caption.split('\n')[0].slice(0, 500)
    post.metadata = {
      ...post.metadata,
      captionSource: 'rendered-dom',
    } as typeof post.metadata
  }
  if (details?.creator && /^[A-Za-z0-9._]{1,30}$/.test(details.creator))
    post.creator = details.creator
  return post
}

export async function renderInstagramPost(
  url: string,
  signal: AbortSignal,
  trace?: TraceRecorder,
  options: {
    recordVideos?: boolean
    launch?: () => Promise<Browser>
    timeoutMs?: number
    stepTimeoutMs?: number
    walkTimeoutMs?: number
    navigationPause?: (
      milliseconds: number,
      signal: AbortSignal,
    ) => Promise<void>
  } = {},
) {
  instagramPostId(url)
  signal.throwIfAborted()
  let browser: Browser
  try {
    browser = await (
      options.launch ??
      (() =>
        chromium.launch({
          channel: process.env.CAPTURE_BROWSER_CHANNEL || 'chrome',
          headless: true,
          chromiumSandbox: true,
          timeout: 15000,
        }))
    )()
  } catch {
    throw new CaptureStopped(
      'Capture browser could not start. Install Chrome or configure CAPTURE_BROWSER_CHANNEL, then resume.',
      'local-failure',
    )
  }
  let context: BrowserContext | undefined
  const abort = () => {
    void browser.close().catch(() => {})
  }
  signal.addEventListener('abort', abort, { once: true })
  let stopped: CaptureStopped | undefined
  const stop = (reason: CaptureStopped) => {
    stopped ??= reason
  }
  try {
    signal.throwIfAborted()
    context = await browser.newContext({
      acceptDownloads: false,
      serviceWorkers: 'block',
      viewport: { width: 1440, height: 1000 },
    })
    const page = await context.newPage()
    page.setDefaultNavigationTimeout(30000)
    context.on('page', (popup) => {
      if (popup !== page) void popup.close()
    })
    await context.route('**/*', async (route) => {
      const request = route.request()
      const mainNavigation =
        request.isNavigationRequest() && request.frame() === page.mainFrame()
      if (mainNavigation && !allowedRenderRequest(request.url(), url, true)) {
        stop(
          new CaptureStopped(
            'Rendered post redirected away from the selected post. Review source access before resuming.',
            'restriction',
          ),
        )
        return route.abort()
      }
      if (
        !allowedRenderRequest(request.url(), url, false) ||
        (request.isNavigationRequest() && !mainNavigation) ||
        request.resourceType() === 'font' ||
        (request.resourceType() === 'media' && !options.recordVideos)
      )
        return route.abort()
      return route.fallback()
    })
    let consoleMessages = 0
    let failedRequests = 0
    page.on('console', (message) => {
      if (
        !['warning', 'error'].includes(message.type()) ||
        consoleMessages++ >= 10
      )
        return
      trace?.('browser console', message.type(), CODE, {
        message: traceBrowserMessage(message.text()),
        location: traceUrl(message.location().url || ''),
      })
    })
    page.on('pageerror', (error) => {
      if (consoleMessages++ >= 10) return
      trace?.('browser console', 'pageerror', CODE, {
        message: traceBrowserMessage(error.message),
      })
    })
    page.on('requestfailed', (request) => {
      if (
        failedRequests >= 10 ||
        ['media', 'font'].includes(request.resourceType()) ||
        !allowedRenderRequest(request.url(), url, false)
      )
        return
      failedRequests++
      trace?.('browser request', 'failed', CODE, {
        url: traceUrl(request.url()),
        resourceType: request.resourceType(),
        method: request.method(),
        message: traceBrowserMessage(
          request.failure()?.errorText || 'Request failed',
        ),
      })
    })
    page.on('response', (response) => {
      const request = response.request()
      const mainDocument =
        request.isNavigationRequest() && request.frame() === page.mainFrame()
      if (mainDocument || response.status() >= 400)
        trace?.(
          'browser response',
          response.status() >= 400 ? 'error' : 'received',
          CODE,
          {
            url: traceUrl(response.url()),
            httpStatus: response.status(),
            resourceType: request.resourceType(),
            method: request.method(),
            mainDocument,
            retryAfter: (response.headers()['retry-after'] || '').slice(0, 80),
          },
        )
      if (
        request.isNavigationRequest() &&
        request.frame() === page.mainFrame() &&
        [404, 410].includes(response.status())
      )
        stop(
          new CaptureStopped(
            'Instagram reports this post is deleted or unavailable.',
            'source-deleted',
          ),
        )
    })
    trace?.('render', 'started', CODE, {
      url: traceUrl(url),
      browser: 'isolated',
      timeoutMs: RENDER_TIMEOUT_MS,
    })
    await page.goto(url, { waitUntil: 'load' })
    trace?.('render', 'loaded', CODE, { readyState: 'complete' })
    await installPostDom(page)
    const deadline =
      Date.now() +
      Math.min(RENDER_TIMEOUT_MS, options.timeoutMs ?? RENDER_TIMEOUT_MS)
    let activations = 0
    let previousMedia = ''
    let stableSince = 0
    while (true) {
      if (stopped) throw stopped
      signal.throwIfAborted()
      if (!allowedRenderRequest(page.url(), url, true))
        throw new CaptureStopped(
          'Rendered page identity changed.',
          'restriction',
        )
      const html = await page.content()
      const active = await activePostMedia(page)
      if (active?.restriction)
        throw new CaptureStopped(
          'Instagram shows an access restriction.',
          'restriction',
        )
      const videoCandidate =
        active?.videoPresent ||
        active?.videoControlPresent ||
        /\/(reels?|tv)\//.test(url)
      if (activations < 2 && videoCandidate && !active?.videoPlaying) {
        const action = await activatePostMedia(page)
        if (action) {
          activations++
          trace?.('media interaction', action, CODE, { attempt: activations })
          await delay(captureTiming.pollMs, undefined, { signal })
          continue
        }
      }
      try {
        // Do not fill diagnostics with every transient shell/candidate poll.
        const candidate = renderedPostSnapshot(
          html,
          url,
          undefined,
          active?.videoPresent === true,
          active,
        )
        const media = JSON.stringify([
          candidate.urls,
          candidate.metadata.missingImages,
          candidate.metadata.carouselNeedsBrowser,
        ])
        if (media !== previousMedia) {
          previousMedia = media
          stableSince = Date.now()
        }
        if (
          ((!candidate.metadata.missingImages || active?.videoPresent) &&
            Date.now() - stableSince >= captureTiming.imageStableMs) ||
          Date.now() >= deadline
        ) {
          if (stopped) throw stopped
          const post = renderedPostSnapshot(
            html,
            url,
            trace,
            active?.videoPresent === true,
            active,
          )
          trace?.('render', 'ready', CODE, {
            urls: post.urls.length,
            renderedBrowser: true,
          })
          return await readRenderedCarousel(
            page,
            post,
            url,
            signal,
            () => {
              if (stopped) throw stopped
              if (!allowedRenderRequest(page.url(), url, true))
                throw new CaptureStopped(
                  'Rendered page identity changed.',
                  'restriction',
                )
            },
            trace,
            options,
          )
        }
      } catch (error) {
        if (
          !(error instanceof CaptureStopped) ||
          error.category !== 'missing-media'
        )
          throw error
        previousMedia = ''
        stableSince = 0
        if (Date.now() >= deadline) {
          trace?.('render', 'deadline', CODE, { renderedBrowser: true })
          // Preserve the final discovery evidence on a failed render.
          try {
            renderedPostSnapshot(
              html,
              url,
              trace,
              active?.videoPresent === true,
            )
          } catch {}
          throw new CaptureStopped(
            'No usable uncropped post image appeared after browser rendering. Review the post in the browser helper.',
            'missing-media',
          )
        }
      }
      await delay(captureTiming.pollMs, undefined, { signal })
    }
  } catch (error) {
    if (stopped) throw stopped
    if (error instanceof CaptureStopped) throw error
    if (!signal.aborted && (!context || !browser.isConnected()))
      throw new CaptureStopped(
        'Capture browser stopped unexpectedly. Review local setup before resuming.',
        'local-failure',
      )
    throw new CaptureStopped(
      signal.aborted
        ? 'Rendered capture reached its operation deadline.'
        : 'Rendered page could not finish loading.',
      'source-unavailable',
    )
  } finally {
    signal.removeEventListener('abort', abort)
    await context?.close().catch(() => {})
    await browser.close().catch(() => {})
  }
}

export async function downloadRenderedPost(
  url: string,
  fetcher: typeof fetch = fetch,
  signal = AbortSignal.timeout(captureTiming.operationTimeoutMs),
  trace?: TraceRecorder,
): Promise<Awaited<ReturnType<typeof downloadPostMedia>>> {
  const post = await renderInstagramPost(url, signal, trace, {
    recordVideos: true,
  })
  try {
    const source = await downloadPostMedia(post, fetcher, signal, trace)
    if (post.recordingIssue && !source.stopReason)
      return {
        ...source,
        stopReason: post.recordingIssue,
        issueCategory: 'video-needed',
      }
    if (!source.stopReason && !post.metadata.carouselWalk.reachedEnd)
      return {
        ...source,
        stopReason:
          post.metadata.carouselWalk.reason ||
          'Carousel traversal remains incomplete.',
        issueCategory: post.metadata.carouselWalk.reason.includes(
          'playback may hide',
        )
          ? ('video-needed' as const)
          : ('incomplete' as const),
      }
    return source
  } catch (error) {
    if (error instanceof CaptureStopped) throw error
    throw new CaptureStopped(
      'Rendered post media could not be read or decoded.',
      'source-unavailable',
    )
  }
}
