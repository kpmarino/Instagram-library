import { expect, it } from 'vitest'
import {
  allowedRenderRequest,
  renderedPostSnapshot,
} from '../src/services/media/rendered-instagram.server'
const url = 'https://www.instagram.com/p/RENDER/'
const full = 'https://a.cdninstagram.com/photo.jpg?oh=signed'
const cropped = `${full}&stp=c0.0.100.100a_s640x640`
const head = `<meta property="og:url" content="${url}"><meta property="og:image" content="${cropped}">`
it('requires rendered post media rather than accepting a usable OG shell', () => {
  expect(() =>
    renderedPostSnapshot(
      `<meta property="og:url" content="${url}"><meta property="og:image" content="${full}">`,
      url,
    ),
  ).toThrow('Waiting for rendered post media')
  expect(() => renderedPostSnapshot('<main>Loading…</main>', url)).toThrow(
    'Waiting for rendered post identity',
  )
})
it('reads the exact signed full link from a rendered image and records browser provenance', () => {
  const result = renderedPostSnapshot(
    head + `<main><img src="${cropped}" srcset="${full} 1440w"></main>`,
    url,
  )
  expect(result.urls).toEqual([full])
  expect(result.metadata.renderedBrowser).toBe(true)
})
it('does not promote unrelated links or profile images into rendered post media', () => {
  expect(() =>
    renderedPostSnapshot(
      head +
        `<main><a href="/p/OTHER/"><img src="https://a.cdninstagram.com/other.jpg"></a><img alt="user profile picture" src="${full}"></main>`,
      url,
    ),
  ).toThrow()
})
it('keeps deleted pages, login walls and mismatched post identities distinct', () => {
  expect(() =>
    renderedPostSnapshot("<body>Sorry, this page isn't available.</body>", url),
  ).toThrow(expect.objectContaining({ category: 'source-deleted' }))
  expect(() =>
    renderedPostSnapshot('<form action="/login/"></form>', url),
  ).toThrow(expect.objectContaining({ category: 'restriction' }))
  expect(() =>
    renderedPostSnapshot(
      '<meta property="og:url" content="https://www.instagram.com/p/OTHER/">',
      url,
    ),
  ).toThrow(expect.objectContaining({ category: 'restriction' }))
})
it.each([head, ''])(
  'reports a rendered age gate as a blocking restriction even without post media (%s)',
  (identity) => {
    expect(() =>
      renderedPostSnapshot(
        identity +
          '<main><h1>Age-restricted content</h1><p>This content is age-restricted based on your age or account settings. Log in to continue.</p></main>',
        url,
      ),
    ).toThrow(
      expect.objectContaining({
        category: 'restriction',
        message: expect.stringContaining('eligible signed-in account'),
      }),
    )
  },
)
it('ignores age-gate strings in scripts and styles on accessible posts', () => {
  const result = renderedPostSnapshot(
    head +
      `<script type="application/json">{"translation":"This content is age-restricted based on your age or account settings."}</script><style>/* This content is age-restricted based on your age or account settings. */</style><main><img src="${full}"></main>`,
    url,
  )
  expect(result.urls).toEqual([full])
})
it('allows post rendering resources but confines top-level navigation to the selected post', () => {
  expect(
    allowedRenderRequest(
      'https://www.instagram.com/artist/p/RENDER/',
      url,
      true,
    ),
  ).toBe(true)
  for (const target of [
    'https://www.instagram.com/p/OTHER/',
    'https://www.instagram.com/accounts/login/',
    'https://evil.invalid/',
    'http://127.0.0.1/',
    'https://www.instagram.com:444/p/RENDER/',
  ])
    expect(allowedRenderRequest(target, url, true)).toBe(false)
  expect(
    allowedRenderRequest(
      'https://static.cdninstagram.com/bundle.js',
      url,
      false,
    ),
  ).toBe(true)
  expect(
    allowedRenderRequest('https://static.xx.fbcdn.net/bundle.js', url, false),
  ).toBe(true)
  expect(
    allowedRenderRequest('https://cdninstagram.com.evil.invalid/x', url, false),
  ).toBe(false)
})
it('bounds rendered document size', () => {
  expect(() =>
    renderedPostSnapshot(' '.repeat(3 * 1024 * 1024 + 1), url),
  ).toThrow('size limit')
})
it('classifies unavailable browser setup as a blocking local failure without requesting a page', async () => {
  const { renderInstagramPost } =
    await import('../src/services/media/rendered-instagram.server')
  await expect(
    renderInstagramPost(url, AbortSignal.timeout(1000), undefined, {
      launch: async () => {
        throw Error('not installed')
      },
    }),
  ).rejects.toMatchObject({ category: 'local-failure' })
})

it('admits verified active video without a matching poster and permits a video-only post without image URLs', () => {
  const html = `<meta property="og:url" content="${url}"><main><video src="blob:https://www.instagram.com/local"></video></main>`
  expect(() => renderedPostSnapshot(html, url)).toThrow()
  expect(renderedPostSnapshot(html, url, undefined, true).urls).toEqual([])
  expect(() =>
    renderedPostSnapshot(
      '<meta property="og:url" content="https://www.instagram.com/p/OTHER/"><main><video></video></main>',
      url,
      undefined,
      true,
    ),
  ).toThrow(expect.objectContaining({ category: 'restriction' }))
})

it('accepts plural Reels redirects only for the same post identity', () => {
  const reel = 'https://www.instagram.com/reel/FOOD/'
  expect(
    allowedRenderRequest('https://www.instagram.com/reels/FOOD/', reel, true),
  ).toBe(true)
  expect(
    allowedRenderRequest('https://www.instagram.com/reels/OTHER/', reel, true),
  ).toBe(false)
})
it('uses the complete rendered caption and creator after identity verification', () => {
  const caption =
    'Recipe\n\nIngredients:\n2 cups rice\n\nMethod:\nCook, then serve. #dinner'
  const post = renderedPostSnapshot(
    head + `<main><img src="${full}"></main>`,
    url,
    undefined,
    false,
    { caption, creator: 'chef' },
  )
  expect(post.caption).toBe(caption)
  expect(post.title).toBe('Recipe')
  expect(post.creator).toBe('chef')
  expect(post.metadata).toMatchObject({ captionSource: 'rendered-dom' })
  expect(() =>
    renderedPostSnapshot(
      '<meta property="og:url" content="https://www.instagram.com/p/OTHER/">',
      url,
      undefined,
      true,
      { caption },
    ),
  ).toThrow('identity')
})
