import { it, expect, vi } from 'vitest'
import { walkCarousel, type CarouselSlide } from '../src/domain/media/carousel'
import { CaptureStopped } from '../src/domain/media/capture-issue'
const slides = (n: number): CarouselSlide[] =>
  Array.from({ length: n }, (_, index) => ({
    key: String(index),
    hasPrevious: index > 0,
    hasNext: index < n - 1,
    videoPresent: false,
    asset: {
      url: `https://a.cdninstagram.com/${index}.jpg?oh=signed`,
      kind: 'image',
    },
  }))
function adapter(items: CarouselSlide[], start = 0) {
  let index = start
  return {
    snapshot: vi.fn(async () => items[index]),
    step: vi.fn(async (direction: 'next' | 'previous') => {
      index += direction === 'next' ? 1 : -1
    }),
    check: vi.fn(),
  }
}
it('rewinds and walks every carousel slide in source order', async () => {
  const a = adapter(slides(4), 2)
  const result = await walkCarousel(a, 4)
  expect(result).toMatchObject({
    visitedSlides: 4,
    reachedEnd: true,
    reason: '',
  })
  expect(result.assets.map((x) => x.slide)).toEqual([0, 1, 2, 3])
  expect(a.step.mock.calls.map((x) => x[0])).toEqual([
    'previous',
    'previous',
    'next',
    'next',
    'next',
  ])
})
it('keeps duplicate image files once while counting distinct slide positions', async () => {
  const items = slides(3)
  items[1].asset = items[0].asset
  const result = await walkCarousel(adapter(items), 3)
  expect(result.assets).toHaveLength(2)
  expect(result.visitedSlides).toBe(3)
  expect(result.reachedEnd).toBe(true)
})
it('retains a video cover and navigates to the following static slide without playing it', async () => {
  const items = slides(3)
  items[1] = {
    ...items[1],
    videoPresent: true,
    videoEnded: false,
    asset: { ...items[1].asset!, kind: 'video-cover' },
  }
  const result = await walkCarousel(adapter(items), 3)
  expect(result.reachedEnd).toBe(true)
  expect(result.assets.map((x) => x.kind)).toEqual([
    'image',
    'video-cover',
    'image',
  ])
})
it('does not declare a paused video with unknown remaining controls complete', async () => {
  const items = slides(1)
  items[0].videoPresent = true
  items[0].videoEnded = false
  items[0].asset!.kind = 'video-cover'
  expect(await walkCarousel(adapter(items))).toMatchObject({
    reachedEnd: false,
    reason: expect.stringContaining('playback'),
  })
})
it('keeps static one-image posts complete without a playback wait', async () => {
  expect(await walkCarousel(adapter(slides(1)))).toMatchObject({
    visitedSlides: 1,
    reachedEnd: true,
  })
})
it('retains prior images when Next stalls or a following slide has only a crop', async () => {
  const items = slides(2)
  const a = adapter(items)
  a.step.mockImplementation(async () => {})
  expect(await walkCarousel(a)).toMatchObject({
    reachedEnd: false,
    assets: [expect.anything()],
    reason: expect.stringContaining('Next did not change'),
  })
  items[1].asset!.url += '&stp=c0.0.100.100a'
  expect(await walkCarousel(adapter(items))).toMatchObject({
    reachedEnd: false,
    assets: [expect.anything()],
    reason: expect.stringContaining('no exposed uncropped'),
  })
})
it('does not declare early disappearance of controls complete', async () => {
  const items = slides(1)
  expect(await walkCarousel(adapter(items), 5)).toMatchObject({
    reachedEnd: false,
    reason: expect.stringContaining('all known slides'),
  })
})
it('bounds navigation to 20 slides and catches cycles', async () => {
  const result = await walkCarousel(adapter(slides(21)), 21)
  expect(result).toMatchObject({
    visitedSlides: 20,
    reachedEnd: false,
    assets: expect.any(Array),
    reason: expect.stringContaining('20-slide limit'),
  })
  const items = slides(3)
  items[2].key = items[0].key
  expect(await walkCarousel(adapter(items))).toMatchObject({
    reachedEnd: false,
    reason: expect.stringContaining('looped'),
  })
})
it('propagates source restriction checks instead of continuing the walk', async () => {
  const a = adapter(slides(3))
  a.check
    .mockImplementationOnce(() => {})
    .mockImplementation(() => {
      throw new CaptureStopped('restriction', 'restriction')
    })
  await expect(walkCarousel(a)).rejects.toMatchObject({
    category: 'restriction',
  })
  expect(a.step).not.toHaveBeenCalled()
})
it('keeps all production capture waits at least one second and reserves time for slow navigation', async () => {
  const { captureTiming } = await import('../src/domain/media/capture-timing')
  expect(Math.min(...Object.values(captureTiming))).toBeGreaterThanOrEqual(1000)
  expect(captureTiming.navigationMinMs).toBe(6000)
  expect(captureTiming.navigationMaxMs).toBe(10000)
  expect(captureTiming.walkTimeoutMs).toBeGreaterThan(
    38 * (captureTiming.navigationMaxMs + captureTiming.imageStableMs),
  )
  expect(captureTiming.operationTimeoutMs).toBeGreaterThan(
    captureTiming.walkTimeoutMs + 60000,
  )
})

it('tracks coverless video slides independently and advances to the following images', async () => {
  const items = slides(3)
  items[0].videoPresent = true
  items[0].asset = null
  const result = await walkCarousel(adapter(items), 3)
  expect(result).toMatchObject({
    reachedEnd: true,
    videoSlides: [0],
    imageSlides: [1, 2],
    visitedSlides: 3,
  })
  expect(result.assets.map((a) => a.slide)).toEqual([1, 2])
})
it('recognises video-only retrieval without requiring any cover image', async () => {
  const items = slides(1)
  items[0].videoPresent = true
  items[0].asset = null
  expect(await walkCarousel(adapter(items), 1)).toMatchObject({
    reachedEnd: true,
    videoSlides: [0],
    imageSlides: [],
    assets: [],
  })
})

it('awaits playback before navigating and uses controls revealed at its end', async () => {
  const first = {
    ...slides(1)[0],
    videoPresent: true,
    videoEnded: false,
    hasNext: false,
  }
  const second = { ...slides(2)[1] }
  let recorded = false
  const a = {
    snapshot: vi.fn(async (previous?: CarouselSlide) =>
      previous ? second : first,
    ),
    step: vi.fn(async () => {
      expect(recorded).toBe(true)
    }),
    check: vi.fn(),
    visit: vi.fn(async (slide: CarouselSlide, position: number) => {
      if (!position) {
        await Promise.resolve()
        recorded = true
        return { ...slide, hasNext: true, videoEnded: true }
      }
    }),
  }
  const result = await walkCarousel(a)
  expect(result.reachedEnd).toBe(true)
  expect(result.videoSlides).toEqual([0])
  expect(result.imageSlides).toEqual([1])
  expect(a.step).toHaveBeenCalledOnce()
})
