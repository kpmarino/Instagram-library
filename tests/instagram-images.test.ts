import { it, expect, vi } from 'vitest'
import {
  parsePublicPost,
  downloadPublicPost,
} from '../src/services/media/public-instagram.server'
import { createCaptureTrace } from '../src/domain/media/capture-trace'
const postUrl = 'https://www.instagram.com/p/IMAGES/'
const cdn = (name: string, stp = 'dst-jpegr_e35_tt6') =>
  `https://scontent.cdninstagram.com/${name}.jpg?stp=${stp}&oh=signed-${name}`
const head = (og = cdn('one', 'dst-jpg_e35_s640x640_tt6')) =>
  `<meta property="og:url" content="${postUrl}"><meta property="og:image" content="${og}">`
const json = (value: unknown) =>
  `<script type="application/json">${JSON.stringify(value)}</script>`
const media = (name: string) => ({
  image_versions2: {
    candidates: [
      { url: cdn(name, 'dst-jpg_s640x640_tt6'), width: 640 },
      { url: cdn(name), width: 1440 },
    ],
  },
})

it('recovers a full image from a preload when initial HTML has no body image', () => {
  const full = cdn('one')
  const html =
    head() +
    `<link rel="preload" as="image" href="${full.replaceAll('&', '&amp;')}">`
  const { trace, record } = createCaptureTrace('job', 'item')
  expect(parsePublicPost(html, postUrl, record).urls).toEqual([full])
  expect(trace.events).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        stage: 'image choice',
        details: expect.objectContaining({ source: 'image preload' }),
      }),
    ]),
  )
  expect(JSON.stringify(trace)).not.toContain('signed-one')
})

it('rejects every sized rendition, even when larger than 180, without inventing an original', () => {
  for (const transform of [
    'dst-jpg_s640x640_tt6',
    'dst-jpg_s1080x1350_tt6',
    'dst-jpg_p1440x1440_tt6',
    'c0.0.1440.1440a_dst-jpg',
  ]) {
    const html =
      head(cdn('one', transform)) +
      `<link rel="preload" as="image" href="${cdn('one', transform)}">`
    expect(() => parsePublicPost(html, postUrl)).toThrow('No uncropped')
  }
})

it('searches all occurrences of a known image identity without accepting unrelated preloads or host/path collisions', () => {
  const full = cdn('one')
  const html =
    head() +
    json({ cache: { rendition: full }, unrelated: media('other') }) +
    `<link rel="preload" as="image" href="${cdn('related')}">` +
    `<link rel="preload" as="image" href="${full.replace('scontent.', 'another.')}">`
  expect(parsePublicPost(html, postUrl).urls).toEqual([full])
})

it('uses exact-post carousel data to select one original rendition per slide in source order', () => {
  const html =
    head() +
    json({
      result: {
        code: 'IMAGES',
        carousel_media: [media('one'), media('two'), media('three')],
      },
      recommendations: { code: 'OTHER', ...media('unrelated') },
    })
  const result = parsePublicPost(html, postUrl)
  expect(result.urls).toEqual([cdn('one'), cdn('two'), cdn('three')])
  expect(result.metadata.carouselNeedsBrowser).toBe(true)
  expect(result.metadata.missingImages).toBeUndefined()
})

it('recognizes exact-shortcode sidecar nodes and does not promote unrelated JSON identities', () => {
  const html =
    head() +
    json({
      shortcode: 'IMAGES',
      edge_sidecar_to_children: {
        edges: [
          { node: { display_url: cdn('one') } },
          { node: { display_url: cdn('two') } },
        ],
      },
      related: { shortcode: 'OTHER', display_url: cdn('other') },
    })
  expect(parsePublicPost(html, postUrl).urls).toEqual([cdn('one'), cdn('two')])
})

it('recovers carousel siblings confined to the verified image list, excluding recommendations and profile images', () => {
  const html =
    head() +
    `<main><ul><li><img src="${cdn('one')}"></li><li><img src="${cdn('two')}"></li><li><img alt="artist profile picture" src="${cdn('avatar')}"></li></ul><ul><li><a href="/p/OTHER/"><img src="${cdn('related')}"></a></li></ul><img src="${cdn('outside')}"></main>`
  expect(parsePublicPost(html, postUrl).urls).toEqual([cdn('one'), cdn('two')])
})

it('chooses the largest acceptable image preload srcset with its exact signed query', () => {
  const small = cdn('one', 'dst-jpg_s1080x1080_tt6')
  const full = cdn('one')
  const html =
    head() +
    `<link rel="preload" as="image" imagesrcset="${small} 2000w, ${full} 1440w" href="${small}">`
  expect(parsePublicPost(html, postUrl).urls).toEqual([full])
})

it('keeps distinct srcset filenames in one image group and deduplicates repeated image occurrences', () => {
  const html =
    head() +
    `<article><img src="${cdn('one')}" srcset="${cdn('small')} 640w, ${cdn('full')} 1440w"><img src="${cdn('one')}"></article>`
  expect(parsePublicPost(html, postUrl).urls).toEqual([cdn('full')])
})

it('ignores malformed scripts and does not evaluate executable JavaScript', () => {
  const html =
    head() +
    `<script type="application/json">{broken}</script><script>window.data=${JSON.stringify({ code: 'IMAGES', ...media('other') })}</script><link rel="preload" as="image" href="${cdn('one')}">`
  expect(parsePublicPost(html, postUrl).urls).toEqual([cdn('one')])
})

it('downloads only acceptable originals and reports missing slides without claiming success for the entire carousel', async () => {
  const page =
    head() +
    json({
      code: 'IMAGES',
      carousel_media: [
        media('one'),
        {
          image_versions2: {
            candidates: [{ url: cdn('two', 'dst-jpg_s640x640_tt6') }],
          },
        },
      ],
    })
  const bytes = Buffer.from('ffd8ff000102030405060708090a0b', 'hex')
  const fetcher = vi.fn<typeof fetch>(async (url) =>
    url === postUrl
      ? new Response(page, { headers: { 'content-type': 'text/html' } })
      : new Response(bytes, { headers: { 'content-type': 'image/jpeg' } }),
  )
  const result = await downloadPublicPost(postUrl, fetcher)
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([postUrl, cdn('one')])
  expect(result.files).toHaveLength(1)
  expect(result.stopReason).toContain('Some post images')
  expect(result.issueCategory).toBe('missing-media')
  expect(result.metadata.missingImages).toBe(1)
})

it.each([404, 410])(
  'ignores a post page reported unavailable with HTTP %s',
  async (status) => {
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response('', { status }),
    )
    await expect(downloadPublicPost(postUrl, fetcher)).rejects.toMatchObject({
      category: 'source-deleted',
    })
    expect(fetcher).toHaveBeenCalledOnce()
  },
)
it('recognizes a visible deleted-page message before post-identity checks', () => {
  expect(() =>
    parsePublicPost(
      "<body><h2>Sorry, this page isn't available.</h2></body>",
      postUrl,
    ),
  ).toThrow(expect.objectContaining({ category: 'source-deleted' }))
  expect(() =>
    parsePublicPost(
      '<body><form action="/login/">Sorry, this page isn\'t available.</form></body>',
      postUrl,
    ),
  ).toThrow(expect.objectContaining({ category: 'restriction' }))
})
it('does not interpret deleted-post wording inside embedded data as a deleted page', () => {
  const html =
    head() +
    json({ caption: "Sorry, this page isn't available." }) +
    `<article><img src="${cdn('one')}"></article>`
  expect(parsePublicPost(html, postUrl).urls).toEqual([cdn('one')])
})
it('keeps CDN 404 failures distinct from deleted post pages', async () => {
  const page = head() + `<article><img src="${cdn('one')}"></article>`
  const fetcher = vi.fn<typeof fetch>(async (url) =>
    url === postUrl
      ? new Response(page, { headers: { 'content-type': 'text/html' } })
      : new Response('', { status: 404 }),
  )
  await expect(downloadPublicPost(postUrl, fetcher)).rejects.toMatchObject({
    category: 'source-unavailable',
  })
})
it('recognizes generic deleted-page identity but preserves valid post captions', () => {
  expect(() =>
    parsePublicPost(
      '<meta property="og:url" content="https://www.instagram.com/"><body>Sorry, this page isn\'t available.</body>',
      postUrl,
    ),
  ).toThrow(expect.objectContaining({ category: 'source-deleted' }))
  expect(
    parsePublicPost(
      head() +
        `<article><img src="${cdn('one')}"><p>Sorry, this page isn't available.</p></article>`,
      postUrl,
    ).urls,
  ).toEqual([cdn('one')])
})
it('spaces sequential CDN file downloads by at least the configured one-second gap', async () => {
  const { downloadPostMedia } =
    await import('../src/services/media/public-instagram.server')
  const post = parsePublicPost(
    head() +
      `<article><img src="${cdn('one')}"><img src="${cdn('two')}"></article>`,
    postUrl,
  )
  const requestedAt: number[] = []
  const files = await downloadPostMedia(post, async () => {
    requestedAt.push(Date.now())
    return new Response(Buffer.from('ffd8ff000102030405060708090a0b', 'hex'), {
      headers: { 'content-type': 'image/jpeg' },
    })
  })
  expect(files.files).toHaveLength(2)
  expect(requestedAt[1] - requestedAt[0]).toBeGreaterThanOrEqual(990)
})
