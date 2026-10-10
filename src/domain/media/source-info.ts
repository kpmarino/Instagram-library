import { z } from 'zod'
export const browserSourceInfo = z
  .object({
    url: z.string().url().max(4096),
    creator: z.string().regex(/^[A-Za-z0-9._]{1,30}$/),
    caption: z.string().max(20000),
    capturedAt: z.iso.datetime({ offset: true }),
    method: z.literal('browser-selected'),
    completeness: z.literal('visible-only'),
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
    url.password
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
  if (postId(info.url) !== postId(itemUrl))
    throw new Error('Captured details belong to a different post.')
  return { ...info, sourceId: postId(info.url) }
}
