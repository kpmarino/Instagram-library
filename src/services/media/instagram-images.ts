import type { CheerioAPI } from 'cheerio'
import type { AnyNode } from 'domhandler'
import {
  isInstagramMediaUrl,
  isUncroppedInstagramMediaUrl,
} from '../../domain/media/source-info'
import { traceUrl, type TraceRecorder } from '../../domain/media/capture-trace'

type Reference = { url: string; size: number; source: string }
type ImageGroup = { identities: Set<string>; references: Reference[] }
type JsonObject = Record<string, unknown>
const object = (value: unknown): value is JsonObject =>
  !!value && typeof value === 'object' && !Array.isArray(value)

// Query parameters distinguish renditions, not images. Never use this identity
// as a download URL: keep the selected reference, including its signature.
function identity(value: string) {
  if (!isInstagramMediaUrl(value)) return ''
  const url = new URL(value)
  return url.origin + url.pathname
}
function imageReferences(media: JsonObject): Reference[] {
  const result: Reference[] = []
  for (const key of ['display_uri', 'display_url', 'thumbnail_src'])
    if (typeof media[key] === 'string')
      result.push({ url: media[key], size: 0, source: 'post JSON' })
  const versions = media.image_versions2
  const candidates = object(versions) ? versions.candidates : undefined
  const resources = media.display_resources
  for (const candidate of [
    ...(Array.isArray(candidates) ? candidates : []),
    ...(Array.isArray(resources) ? resources : []),
  ]) {
    if (!object(candidate)) continue
    const url = candidate.url ?? candidate.src
    if (typeof url === 'string')
      result.push({
        url,
        size: Number(candidate.width ?? candidate.config_width) || 0,
        source: 'post JSON',
      })
  }
  return result
}

export function selectInstagramImages(
  $: CheerioAPI,
  sourceId: string,
  ogImage: string,
  trace?: TraceRecorder,
) {
  const groups: ImageGroup[] = []
  const occurrences: Reference[] = []
  let carousel = false
  let expectedSlides = 0
  const addGroup = (references: Reference[]) => {
    references = references.filter((ref) => !!identity(ref.url))
    if (!references.length) return
    const ids = new Set(references.map((ref) => identity(ref.url)))
    const existing = groups.find((g) =>
      [...ids].some((id) => g.identities.has(id)),
    )
    if (existing) {
      for (const id of ids) existing.identities.add(id)
      existing.references.push(...references)
    } else groups.push({ identities: ids, references })
  }
  const srcset = (value: string, source: string): Reference[] =>
    value
      .split(',')
      .filter((part) => part.trim())
      .map((part) => {
        const [url, size] = part.trim().split(/\s+/)
        return { url, size: parseFloat(size) || 0, source }
      })
  const elementReferences = (el: AnyNode): Reference[] => {
    const image = $(el)
    return [
      ...srcset(image.attr('srcset') || '', 'img srcset'),
      { url: image.attr('src') || '', size: 0, source: 'img src' },
    ]
  }
  const eligibleImage = (el: AnyNode) => {
    const image = $(el)
    const width = Number(image.attr('width'))
    return (
      !/profile picture/i.test(image.attr('alt') || '') &&
      !(width && width <= 180)
    )
  }

  // Parse only inert JSON already supplied in this document. Exact post identity
  // is required before a record may introduce slide identities. Other records
  // may supply another rendition of a known identity, but never unrelated media.
  $('script[type="application/json"], script[type="application/ld+json"]').each(
    (_i, el) => {
      let data: unknown
      try {
        data = JSON.parse($(el).text())
      } catch {
        return
      }
      const pending: unknown[] = [data]
      while (pending.length) {
        const value = pending.pop()
        if (typeof value === 'string') {
          if (identity(value))
            occurrences.push({ url: value, size: 0, source: 'JSON occurrence' })
          continue
        }
        if (!value || typeof value !== 'object') continue
        if (
          object(value) &&
          (value.code === sourceId || value.shortcode === sourceId)
        ) {
          const sidecar = value.edge_sidecar_to_children
          const edges = object(sidecar) ? sidecar.edges : undefined
          const slides = Array.isArray(value.carousel_media)
            ? value.carousel_media
            : Array.isArray(edges)
              ? edges.map((edge) => (object(edge) ? edge.node : null))
              : []
          if (slides.length) {
            expectedSlides = Math.max(expectedSlides, slides.length)
            carousel = true
            for (const slide of slides)
              if (object(slide)) addGroup(imageReferences(slide))
          } else addGroup(imageReferences(value))
        }
        for (const child of Object.values(value).reverse()) pending.push(child)
      }
    },
  )

  $('article img, [aria-label="Video player"] img').each((_i, el) => {
    if (eligibleImage(el)) addGroup(elementReferences(el))
  })
  const ogIdentity = identity(ogImage)
  // OG identifies the first image; it is not the sole candidate or the carousel.
  if (!groups.length && ogIdentity)
    addGroup([{ url: ogImage, size: 0, source: 'Open Graph' }])
  const belongs = (references: Reference[]) =>
    references.some((ref) => {
      const id = identity(ref.url)
      return (
        !!id && (id === ogIdentity || groups.some((g) => g.identities.has(id)))
      )
    })
  $('main img').each((_i, el) => {
    if (!eligibleImage(el) || $(el).closest('a').length) return
    const references = elementReferences(el)
    if (!belongs(references)) return
    addGroup(references)
    // Rendered carousels can expose sibling slides without article wrappers.
    // Confine expansion to the anchored image's list, excluding linked tiles.
    const list = $(el).closest('ul')
    if (list.length)
      list.find('li img').each((_j, sibling) => {
        if (eligibleImage(sibling) && !$(sibling).closest('a').length) {
          addGroup(elementReferences(sibling))
          carousel = true
        }
      })
  })

  $('img').each((_i, el) => {
    occurrences.push(...elementReferences(el))
  })
  $('link[rel~="preload"][as="image"]').each((_i, el) => {
    occurrences.push(
      { url: $(el).attr('href') || '', size: 0, source: 'image preload' },
      ...srcset($(el).attr('imagesrcset') || '', 'image preload srcset'),
    )
  })
  trace?.(
    'image discovery',
    'checked',
    'instagram-images.ts:selectInstagramImages',
    {
      imageGroups: groups.length,
      imagePreloads: $('link[rel~="preload"][as="image"]').length,
      carousel,
      policy:
        'Match origin/path identity; select original signed rendition per slide',
    },
  )

  const urls: string[] = []
  for (const group of groups) {
    const references = [
      ...group.references,
      ...occurrences.filter((ref) => group.identities.has(identity(ref.url))),
    ]
    const seen = new Set<string>()
    const accepted = references
      .filter((ref) => {
        if (seen.has(ref.url)) return false
        seen.add(ref.url)
        const valid = isUncroppedInstagramMediaUrl(ref.url)
        const transform = new URL(ref.url).searchParams
          .getAll('stp')
          .join('_')
          .slice(0, 120)
        trace?.(
          'image candidate',
          valid ? 'accepted' : 'rejected',
          'instagram-images.ts:selectInstagramImages',
          {
            url: traceUrl(ref.url),
            transform,
            source: ref.source,
            reason: valid
              ? 'Allowed CDN; no crop or size transform'
              : /(?:^|_)c\d+(?:[._x]|$)/i.test(transform)
                ? 'Explicit crop transform in stp'
                : 'Explicit size transform in stp',
          },
        )
        return valid
      })
      .sort((a, b) => b.size - a.size)
    if (accepted[0]) {
      urls.push(accepted[0].url)
      trace?.(
        'image choice',
        'selected',
        'instagram-images.ts:selectInstagramImages',
        {
          url: traceUrl(accepted[0].url),
          source: accepted[0].source,
          srcsetDescriptor: accepted[0].size,
          selection:
            'Largest exposed rendition without crop or size transforms',
        },
      )
    }
  }
  return {
    urls: [...new Set(urls)],
    carousel,
    missingImages: groups.length - urls.length,
    expectedSlides,
  }
}
