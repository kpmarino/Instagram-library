import { it, expect } from 'vitest'
import { createCaptureTrace, traceUrl } from '../src/domain/media/capture-trace'
import { parsePublicPost } from '../src/services/media/public-instagram.server'
it('redacts signed URL queries, credentials and fragments and bounds traces', () => {
  expect(
    traceUrl('https://owner:secret@cdn.example/photo.jpg?oh=secret#token'),
  ).toBe('https://cdn.example/photo.jpg')
  const { trace, record } = createCaptureTrace('job', 'item')
  for (let i = 0; i < 110; i++)
    record('fetch', 'requested', 'source:fn', { bytes: i })
  expect(trace.events).toHaveLength(100)
  expect(trace.truncated).toBe(true)
})
it('explains a cropped-only failure without storing HTML or signed queries', () => {
  const { trace, record } = createCaptureTrace('job', 'item')
  const html =
    '<meta property="og:url" content="https://www.instagram.com/p/TRACE/"><meta property="og:image" content="https://scontent.cdninstagram.com/photo.jpg?stp=c0.150.640.640a_dst-jpg&oh=secret">'
  expect(() =>
    parsePublicPost(html, 'https://www.instagram.com/p/TRACE/', record),
  ).toThrow('No uncropped')
  expect(trace.events).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        stage: 'image candidate',
        outcome: 'rejected',
      }),
      expect.objectContaining({ stage: 'selection', outcome: 'empty' }),
    ]),
  )
  expect(JSON.stringify(trace)).not.toContain('oh=secret')
  expect(JSON.stringify(trace)).not.toContain('<meta')
})

it('records HTTP access failures without retrying or logging signed queries', async () => {
  const { downloadPublicPost } =
    await import('../src/services/media/public-instagram.server')
  const { trace, record } = createCaptureTrace('job', 'item')
  let calls = 0
  const fetcher: typeof fetch = async () => {
    calls++
    return new Response('Restricted', { status: 429 })
  }
  await expect(
    downloadPublicPost(
      'https://www.instagram.com/p/TRACE/?token=private',
      fetcher,
      AbortSignal.timeout(1000),
      record,
    ),
  ).rejects.toThrow('HTTP 429')
  expect(calls).toBe(1)
  expect(trace.events).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        stage: 'fetch',
        outcome: 'response',
        details: expect.objectContaining({ httpStatus: 429 }),
      }),
    ]),
  )
  expect(JSON.stringify(trace)).not.toContain('private')
})

it('identifies an initial-HTML crop rather than claiming the rendered post has no full image', () => {
  const { trace, record } = createCaptureTrace('job', 'item')
  const html =
    '<meta property="og:url" content="https://www.instagram.com/p/TRACE/"><meta property="og:image" content="https://scontent.cdninstagram.com/photo.jpg?stp=c288.0.864.864a_dst-jpg_e35_s640x640_tt6&oh=secret">'
  expect(() =>
    parsePublicPost(html, 'https://www.instagram.com/p/TRACE/', record),
  ).toThrow('initial HTML response')
  expect(
    trace.events.find((x) => x.stage === 'image candidate')?.details,
  ).toMatchObject({
    transform: 'c288.0.864.864a_dst-jpg_e35_s640x640_tt6',
    reason: 'Explicit crop transform in stp',
  })
  expect(JSON.stringify(trace)).not.toContain('oh=secret')
})

it('finds a non-article post image by its verified OG path without collecting unrelated images', () => {
  const full =
    'https://scontent.cdninstagram.com/post.jpg?stp=dst-jpegr_e35_tt6&oh=original'
  const html = `<meta property="og:url" content="https://www.instagram.com/p/TRACE/"><meta property="og:image" content="https://scontent.cdninstagram.com/post.jpg?stp=c288.0.864.864a_dst-jpg_s640x640"><main><img src="${full}"><a href="/p/OTHER/"><img src="https://scontent.cdninstagram.com/other.jpg?stp=dst-jpg_e35_tt6"></a><img src="https://scontent.cdninstagram.com/profile.jpg?stp=dst-jpg_s150x150_tt6"></main>`
  expect(
    parsePublicPost(html, 'https://www.instagram.com/p/TRACE/').urls,
  ).toEqual([full])
})
it('bounds browser errors and removes credentials from URLs and console messages', async () => {
  const { traceBrowserMessage } =
    await import('../src/domain/media/capture-trace')
  const message = traceBrowserMessage(
    'Failed https://owner:secret@www.instagram.com/api/test?access_token=signed#fragment access_token="private" authorization=Bearer cookie=privatecookie token=secret password=hidden',
  )
  expect(message).toContain('https://www.instagram.com/api/test')
  for (const secret of [
    'owner:secret',
    '?access_token',
    'signed',
    'fragment',
    'private',
    'privatecookie',
    'secret',
    'hidden',
  ])
    expect(message).not.toContain(secret)
  expect(
    traceBrowserMessage('authorization=Bearer secret-bearer-value'),
  ).not.toContain('secret-bearer-value')
  expect(traceBrowserMessage('x'.repeat(1000))).toHaveLength(500)
})
it('retains an offending browser response and final result after discovery fills the trace', () => {
  const { trace, record } = createCaptureTrace('job', 'item')
  for (let i = 0; i < 105; i++)
    record('image candidate', 'rejected', 'source:fn', { candidate: i })
  record('browser response', 'error', 'browser:response', {
    httpStatus: 429,
    url: 'https://www.instagram.com/api/test',
  })
  record('capture', 'blocked', 'worker:tick')
  expect(trace.events).toHaveLength(100)
  expect(trace.events.some((event) => event.details.httpStatus === 429)).toBe(
    true,
  )
  expect(trace.events.at(-1)?.outcome).toBe('blocked')
})
