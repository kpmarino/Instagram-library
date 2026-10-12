import { it, expect, vi } from 'vitest'
import {
  postId,
  bestImage,
  cdnUrl,
  walkPost,
} from '../extensions/instagram-capture/capture-core.js'
const url = 'https://www.instagram.com/artist/p/CAROUSEL/'
function driver(slides, start = 0) {
  let at = start
  return {
    snapshot: vi.fn(async () => ({
      ...slides[at],
      postUrl: url,
      signature: String(at),
      hasNext: at < slides.length - 1,
      hasPrevious: at > 0,
    })),
    next: vi.fn(async () => at++),
    previous: vi.fn(async () => at--),
    pause: vi.fn(async () => {}),
  }
}
const image = (n) => ({
  asset: { url: `https://scontent.cdninstagram.com/${n}.jpg`, kind: 'image' },
})
it('walks back to the first slide and captures every image and video cover in order', async () => {
  const adapter = driver(
    [
      image(1),
      {
        asset: {
          url: 'https://scontent.cdninstagram.com/cover.jpg',
          kind: 'video-cover',
        },
      },
      image(3),
    ],
    2,
  )
  const result = await walkPost(adapter, url)
  expect(result.assets.map((x) => [x.slide, x.kind])).toEqual([
    [0, 'image'],
    [1, 'video-cover'],
    [2, 'image'],
  ])
  expect(result.reachedEnd).toBe(true)
  expect(result.visitedSlides).toBe(3)
  expect(adapter.previous).toHaveBeenCalledTimes(2)
  expect(adapter.next).toHaveBeenCalledTimes(2)
})
it('keeps signed CDN references intact and chooses the largest exposed srcset', () => {
  const signed =
    'https://scontent.cdninstagram.com/full.jpg?oh=signature&oe=expires'
  expect(
    bestImage(
      'https://scontent.cdninstagram.com/small.jpg',
      `${signed} 1440w, https://scontent.cdninstagram.com/mid.jpg 640w`,
    ),
  ).toBe(signed)
  expect(cdnUrl('https://cdninstagram.com.evil.example/x')).toBe(false)
  expect(cdnUrl('https://user:secret@scontent.cdninstagram.com/x')).toBe(false)
  expect(() => postId('https://www.instagram.com/artist/')).toThrow()
})
it('deduplicates rotating image signatures without skipping carousel traversal', async () => {
  const a = driver([
    {
      asset: {
        url: 'https://a.cdninstagram.com/same.jpg?sig=1',
        kind: 'image',
      },
    },
    {
      asset: {
        url: 'https://a.cdninstagram.com/same.jpg?sig=2',
        kind: 'image',
      },
    },
    image(3),
  ])
  const x = await walkPost(a, url)
  expect(x.assets).toHaveLength(2)
  expect(x.visitedSlides).toBe(3)
  expect(x.reachedEnd).toBe(true)
})
it('does not claim all images when navigation stalls or a slide has no image', async () => {
  const a = driver([image(1), image(2)])
  a.next = vi.fn(async () => {})
  const x = await walkPost(a, url)
  expect(x.reachedEnd).toBe(false)
  expect(x.reason).toContain('Next did not')
  expect(a.next).toHaveBeenCalledTimes(1)
  const missing = await walkPost(driver([image(1), { asset: null }]), url)
  expect(missing.reachedEnd).toBe(false)
  expect(missing.assets).toHaveLength(1)
})
it('bounds traversal and stops when the post changes or access is restricted', async () => {
  const many = await walkPost(
    driver(Array.from({ length: 21 }, (_, i) => image(i))),
    url,
  )
  expect(many.assets).toHaveLength(20)
  expect(many.reachedEnd).toBe(false)
  await expect(
    walkPost(
      {
        ...driver([image(1)]),
        snapshot: async () => ({
          ...image(1),
          postUrl: 'https://www.instagram.com/p/OTHER/',
        }),
      },
      url,
    ),
  ).rejects.toThrow('left the paired post')
  await expect(
    walkPost(driver([{ ...image(1), restriction: true }]), url),
  ).rejects.toThrow('restriction')
})

it('chooses uncropped references without modifying signed parameters and rejects cropped-only slides', async () => {
  const crop =
    'https://scontent.cdninstagram.com/photo.jpg?stp=c0.150.1080.1080a_dst-jpg&oh=signed'
  const full =
    'https://scontent.cdninstagram.com/photo.jpg?stp=dst-jpg_e35&oh=original'
  expect(bestImage(crop, `${crop} 1440w, ${full} 1080w`)).toBe(full)
  expect(bestImage(crop)).toBeNull()
  await expect(
    walkPost(driver([{ asset: { url: crop, kind: 'image' } }]), url),
  ).rejects.toThrow('cropped')
})
