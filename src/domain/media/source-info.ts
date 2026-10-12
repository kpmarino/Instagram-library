import { z } from 'zod'
export function isInstagramMediaUrl(value: string) {
  try {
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
  } catch {
    return false
  }
}
export function isUncroppedInstagramMediaUrl(value: string) {
  if (!isInstagramMediaUrl(value)) return false
  const transform = new URL(value).searchParams.get('stp') || ''
  if (/(?:^|_)c\d+(?:[._x]|$)/i.test(transform)) return false
  const size = transform.match(/(?:^|_)s(\d+)x(\d+)(?:_|$)/i)
  return !size || Math.max(Number(size[1]), Number(size[2])) > 180
}
export const browserSourceInfo = z
  .object({
    url: z.string().url().max(4096),
    creator: z
      .string()
      .regex(/^[A-Za-z0-9._]{1,30}$/)
      .optional(),
    caption: z.string().max(20000),
    capturedAt: z.iso.datetime({ offset: true }),
    method: z.enum(['browser-selected', 'browser-cdn', 'recorded-playback']),
    forceRefresh: z.boolean().default(false),
    completeness: z.literal('visible-only'),
    assets: z
      .array(
        z
          .object({
            url: z.url().max(4096).refine(isInstagramMediaUrl),
            slide: z.number().int().min(0).max(19),
            kind: z.enum(['image', 'video-cover']),
          })
          .strict(),
      )
      .max(20)
      .optional(),
    visitedSlides: z.number().int().min(1).max(20).optional(),
    reachedEnd: z.boolean().optional(),
    restriction: z.enum(['none', 'sign-in-prompt']).default('none'),
  })
  .strict()
function postId(value: string) {
  const url = new URL(value)
  if (
    url.protocol !== 'https:' ||
    !['instagram.com', 'www.instagram.com', 'm.instagram.com'].includes(
      url.hostname,
    ) ||
    url.username ||
    url.password ||
    url.port
  )
    throw new Error('Use an Instagram post URL.')
  const match = url.pathname.match(
    /^\/(?:[A-Za-z0-9._]+\/)?(?:p|reel|tv)\/([A-Za-z0-9_-]+)\/?$/,
  )
  if (!match) throw new Error('Use an Instagram post URL.')
  return match[1]
}
export function parseBrowserSourceInfo(raw: unknown, itemUrl: string) {
  const info = browserSourceInfo.parse(raw)
  if (
    info.method === 'browser-cdn' &&
    info.assets?.some((asset) => !isUncroppedInstagramMediaUrl(asset.url))
  )
    throw new Error(
      'Known cropped CDN variants cannot be attached as full images.',
    )
  if (
    info.forceRefresh &&
    (info.method !== 'browser-cdn' || info.reachedEnd !== true)
  )
    throw new Error(
      'Forced full refresh requires a completed browser carousel capture.',
    )
  if (postId(info.url) !== postId(itemUrl))
    throw new Error('Captured details belong to a different post.')
  return { ...info, sourceId: postId(info.url) }
}
