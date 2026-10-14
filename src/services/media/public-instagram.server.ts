import { isUncroppedInstagramMediaUrl } from '../../domain/media/source-info'
import { traceUrl, type TraceRecorder } from '../../domain/media/capture-trace'
import { load } from 'cheerio'
import {
  mediaType,
  MAX_FILE_BYTES,
  MAX_CAPTURE_BYTES,
  MAX_ASSETS,
} from '../../domain/media/files'
import { CaptureStopped } from '../../domain/media/capture-issue'
export { CaptureStopped } from '../../domain/media/capture-issue'
export function instagramPostId(value: string) {
  const u = new URL(value)
  if (
    u.protocol !== 'https:' ||
    !['www.instagram.com', 'instagram.com', 'm.instagram.com'].includes(
      u.hostname,
    ) ||
    u.username ||
    u.password ||
    u.port
  )
    throw new CaptureStopped(
      'Only public Instagram post URLs are supported by this connector.',
    )
  const id = u.pathname.match(
    /^\/(?:[A-Za-z0-9._]+\/)?(?:p|reel|tv)\/([A-Za-z0-9_-]+)\/?$/,
  )?.[1]
  if (!id) throw new CaptureStopped('Use an Instagram post URL.')
  return id
}
function allowedMedia(value: string) {
  const u = new URL(value)
  return (
    u.protocol === 'https:' &&
    !u.username &&
    !u.password &&
    !u.port &&
    ['cdninstagram.com', 'fbcdn.net'].some((host) =>
      u.hostname.endsWith(`.${host}`),
    )
  )
}
function uncroppedImage(value: string) {
  return isUncroppedInstagramMediaUrl(value)
}
export function parsePublicPost(
  html: string,
  url: string,
  trace?: TraceRecorder,
) {
  const sourceId = instagramPostId(url)
  trace?.('parse', 'started', 'public-instagram.server.ts:parsePublicPost', {
    sourceId,
    htmlCharacters: html.length,
  })
  const $ = load(html)
  const meta = (key: string) =>
    $(`meta[property="${key}"]`).first().attr('content') ?? ''
  if (
    /challenge_required|feedback_required|rate limit|temporarily blocked|checkpoint_required/i.test(
      html,
    ) ||
    $('form[action*="login"]').length
  )
    throw new CaptureStopped(
      'Instagram requires login or shows an access restriction. Review before resuming.',
      'restriction',
    )
  if (!meta('og:url') || instagramPostId(meta('og:url')) !== sourceId)
    throw new CaptureStopped(
      'Public post identity could not be verified. Login or source access may be required.',
      'restriction',
    )
  trace?.(
    'identity',
    'verified',
    'public-instagram.server.ts:parsePublicPost',
    { sourceId },
  )
  trace?.(
    'selectors',
    'checked',
    'public-instagram.server.ts:parsePublicPost',
    {
      selector: 'article img, [aria-label="Video player"] img',
      imageElements: $('article img, [aria-label="Video player"] img').length,
      nextControls: $('._9zm2,[aria-label="Next"],[aria-label="Next image"]')
        .length,
      ogImagePresent: Boolean(meta('og:image')),
      ogVideoPresent: Boolean(meta('og:video') || meta('og:video:secure_url')),
      renderedBrowser: false,
    },
  )
  const inspectImage = (value: string) => {
    const accepted = uncroppedImage(value)
    let reason = 'Invalid or unsupported CDN URL'
    let transform = ''
    try {
      transform = (new URL(value).searchParams.get('stp') || '').slice(0, 120)
      if (allowedMedia(value))
        reason = accepted
          ? 'Allowed CDN; no explicit crop transform'
          : /(?:^|_)c\d+(?:[._x]|$)/i.test(transform)
            ? 'Explicit crop transform in stp'
            : 'Small thumbnail size in stp'
    } catch {}
    trace?.(
      'image candidate',
      accepted ? 'accepted' : 'rejected',
      'public-instagram.server.ts:uncroppedImage',
      {
        url: traceUrl(value),
        transform,
        reason,
      },
    )
    return accepted
  }
  // A public post may render without article. Only admit an outside image when
  // its CDN path matches this verified post's OG image; never harvest related tiles.
  let postImagePath = ''
  try {
    if (allowedMedia(meta('og:image')))
      postImagePath = new URL(meta('og:image')).pathname
  } catch {}
  const images = $('article img, [aria-label="Video player"] img').add(
    $('main img').filter((_i, el) => {
      try {
        return (
          !!postImagePath &&
          new URL($(el).attr('src') || '').pathname === postImagePath
        )
      } catch {
        return false
      }
    }),
  )
  trace?.(
    'post-bound fallback',
    'checked',
    'public-instagram.server.ts:parsePublicPost',
    {
      imageElements: images.length,
      policy: 'Outside article requires matching verified OG media path',
    },
  )
  // Prefer post-body CDN files over branded Open Graph cards. Never alter signed URLs.
  const bodyImages: string[] = []
  images.each((_i, el) => {
    const image = $(el),
      alt = image.attr('alt') || ''
    if (/profile picture/i.test(alt)) {
      trace?.(
        'image element',
        'rejected',
        'public-instagram.server.ts:parsePublicPost',
        { reason: 'Profile picture' },
      )
      return
    }
    const width = Number(image.attr('width'))
    if (width && width <= 180) {
      trace?.(
        'image element',
        'rejected',
        'public-instagram.server.ts:parsePublicPost',
        { reason: 'Width at most 180', width },
      )
      return
    }
    const srcset = (image.attr('srcset') || '')
      .split(',')
      .map((part) => {
        const [url, size] = part.trim().split(/\s+/)
        return { url, size: parseFloat(size) || 0 }
      })
      .filter((x) => {
        try {
          return inspectImage(x.url)
        } catch {
          return false
        }
      })
      .sort((a, b) => b.size - a.size)
    const src = image.attr('src')
    const url = srcset[0]?.url || (src && inspectImage(src) ? src : undefined)
    if (url) {
      trace?.(
        'image choice',
        'selected',
        'public-instagram.server.ts:parsePublicPost',
        {
          url: traceUrl(url),
          srcsetDescriptor: srcset[0]?.size || 0,
          selection: srcset[0]
            ? 'Largest exposed uncropped srcset candidate'
            : 'Image src',
        },
      )
      bodyImages.push(url)
    }
  })
  if (!bodyImages.length && meta('og:image')) {
    let supported = false
    try {
      supported = allowedMedia(meta('og:image'))
    } catch {}
    if (!supported)
      throw new CaptureStopped('Post media uses an unsupported source host.')
  }
  const imageSelection = bodyImages.length
    ? 'rendered-cdn'
    : 'open-graph-preview'
  const urls = [
    ...new Set(
      [
        meta('og:video'),
        meta('og:video:secure_url'),
        ...(bodyImages.length
          ? bodyImages
          : [meta('og:image')].filter(inspectImage)),
      ].filter(Boolean),
    ),
  ]
  trace?.(
    'selection',
    urls.length ? 'selected' : 'empty',
    'public-instagram.server.ts:parsePublicPost',
    {
      selectedFiles: urls.length,
      imageSelection,
      bodyImages: bodyImages.length,
      policy: 'Signed URLs unchanged; no cropped fallback; initial HTML only',
    },
  )
  if (!urls.length)
    throw new CaptureStopped(
      'No uncropped image was found in the initial HTML response. The browser may load a full image after rendering; no cropped preview was downloaded.',
      'missing-media',
    )
  if (urls.length > MAX_ASSETS || urls.some((value) => !allowedMedia(value)))
    throw new CaptureStopped('Post media uses an unsupported source host.')
  const description = meta('og:description').slice(0, 20000)
  const pageTitle = meta('og:title').slice(0, 20000)
  const wrapped = description.match(
    /^[^\n]*? - ([A-Za-z0-9._]+) on ([^:]+): "([\s\S]*)"\.?\s*$/,
  )
  const titled = pageTitle.match(/^(.+?) on Instagram: "([\s\S]*)"$/)
  const fromUrl = (value: string) =>
    new URL(value).pathname.match(/^\/([A-Za-z0-9._]+)\/(?:p|reel|tv)\//)?.[1]
  const creator = fromUrl(meta('og:url')) ?? fromUrl(url) ?? wrapped?.[1]
  const caption = wrapped?.[3] ?? titled?.[2] ?? description
  const title = caption.split('\n')[0].slice(0, 500) || undefined
  const contentType =
    /\/(reel|tv)\//.test(meta('og:url')) ||
    meta('og:video') ||
    meta('og:video:secure_url')
      ? 'video'
      : 'image'
  return {
    sourceId,
    caption,
    creator,
    title,
    contentType,
    urls,
    metadata: {
      displayName: titled?.[1],
      publishedDateText: wrapped?.[2],
      openGraphTitle: pageTitle,
      openGraphDescription: description,
      sourceUrl: meta('og:url'),
      imageSelection,
      mediaClassification:
        contentType === 'video' ? 'video-or-mixed' : 'unknown',
      carouselNeedsBrowser:
        $('._9zm2,[aria-label="Next"],[aria-label="Next image"]').length > 0,
    },
  }
}
async function boundedFetch(
  url: string,
  limit: number,
  allow: (url: string) => boolean,
  fetcher: typeof fetch,
  signal: AbortSignal,
  trace?: TraceRecorder,
) {
  let current = url
  for (let redirects = 0; redirects <= 2; redirects++) {
    if (!allow(current))
      throw new CaptureStopped(
        'Unexpected source redirect. Review before resuming.',
        'restriction',
      )
    trace?.('fetch', 'requested', 'public-instagram.server.ts:boundedFetch', {
      url: traceUrl(current),
      limitBytes: limit,
      redirect: redirects,
    })
    const response = await fetcher(current, {
      redirect: 'manual',
      credentials: 'omit',
      cache: 'no-store',
      headers: {
        'User-Agent': 'InstagramLibrary/0.1 personal-archive',
        Accept: '*/*',
      },
      signal,
    }).catch(() => {
      throw new CaptureStopped(
        'Source request failed or timed out.',
        'source-unavailable',
      )
    })
    trace?.('fetch', 'response', 'public-instagram.server.ts:boundedFetch', {
      url: traceUrl(current),
      httpStatus: response.status,
      contentType: (response.headers.get('content-type') || '').slice(0, 100),
    })
    if ([401, 403, 429].includes(response.status)) {
      await response.body?.cancel()
      throw new CaptureStopped(
        `Source access stopped (HTTP ${response.status}). No automatic retry.`,
        'restriction',
      )
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      await response.body?.cancel()
      if (!location)
        throw new CaptureStopped('Source redirected without a destination.')
      current = new URL(location, current).href
      continue
    }
    if (!response.ok) {
      await response.body?.cancel()
      throw new CaptureStopped(
        `Source returned HTTP ${response.status}. Review before resuming.`,
      )
    }
    const reader = response.body?.getReader()
    if (!reader) throw new CaptureStopped('Source returned no content.')
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > limit) {
        await reader.cancel()
        throw new CaptureStopped(
          'Source response exceeds the capture size limit.',
        )
      }
      chunks.push(part.value)
    }
    trace?.('fetch', 'read', 'public-instagram.server.ts:boundedFetch', {
      url: traceUrl(current),
      bytes: size,
    })
    return {
      bytes: Buffer.concat(chunks),
      type: response.headers.get('content-type') ?? '',
    }
  }
  throw new CaptureStopped('Too many source redirects.')
}
export async function downloadPublicPost(
  url: string,
  fetcher: typeof fetch = fetch,
  signal = AbortSignal.timeout(90000),
  trace?: TraceRecorder,
) {
  try {
    instagramPostId(url)
    const page = await boundedFetch(
      url,
      3 * 1024 * 1024,
      (value) => {
        try {
          return instagramPostId(value) === instagramPostId(url)
        } catch {
          return false
        }
      },
      fetcher,
      signal,
      trace,
    )
    if (!page.type.includes('text/html'))
      throw new CaptureStopped('Source did not return an Instagram page.')
    const post = parsePublicPost(page.bytes.toString('utf8'), url, trace)
    const files = []
    let total = 0
    // One post operation, with sequential media requests and no discovery/crawling.
    let stopReason: string | undefined
    let issueCategory:
      | import('../../domain/media/capture-issue').CaptureIssueCategory
      | undefined
    for (const mediaUrl of post.urls) {
      try {
        const asset = await boundedFetch(
          mediaUrl,
          MAX_FILE_BYTES,
          allowedMedia,
          fetcher,
          signal,
          trace,
        )
        total += asset.bytes.byteLength
        if (total > MAX_CAPTURE_BYTES)
          throw new CaptureStopped('This post exceeds 128 MiB.')
        files.push({
          bytes: asset.bytes,
          mime: mediaType(asset.bytes),
          originalUrl: mediaUrl,
        })
      } catch (error) {
        if (!files.length) throw error
        issueCategory =
          error instanceof CaptureStopped
            ? error.category
            : 'source-unavailable'
        stopReason =
          error instanceof CaptureStopped
            ? error.message
            : 'Media download failed. Review before resuming.'
        break
      }
    }
    return {
      ...post,
      files,
      stopReason,
      ...(issueCategory ? { issueCategory } : {}),
    }
  } catch (error) {
    if (error instanceof CaptureStopped) throw error
    throw new CaptureStopped(
      'Source media could not be read or decoded.',
      'source-unavailable',
    )
  }
}
