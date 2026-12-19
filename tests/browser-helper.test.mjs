import { it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import {
  postId,
  bestImage,
  cdnUrl,
  walkPost,
  navigationPauseMs,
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

it('waits for a delayed video cover before advancing and captures its unchanged CDN URL', async () => {
  const adapter = driver([image(1), image(2)])
  const original = adapter.snapshot
  let reads = 0
  adapter.waitingForCover = vi.fn()
  adapter.snapshot = vi.fn(async () => {
    const s = await original()
    if (adapter.next.mock.calls.length === 0) {
      reads++
      if (reads < 4) return { ...s, videoPresent: true, asset: null }
      return { ...s, asset: { ...s.asset, kind: 'image' } }
    }
    return s
  })
  const result = await walkPost(adapter, url)
  expect(reads).toBe(4)
  expect(result.assets[0]).toEqual({
    ...image(1).asset,
    kind: 'video-cover',
    slide: 0,
  })
  expect(result.assets).toHaveLength(2)
  expect(result.reachedEnd).toBe(true)
  expect(adapter.waitingForCover).toHaveBeenCalledOnce()
  expect(adapter.pause).toHaveBeenCalledTimes(4)
  expect(adapter.next).toHaveBeenCalledOnce()
})

it('does not wait for video covers already exposed or ordinary missing images', async () => {
  const adapter = driver([{ ...image(1), videoPresent: true }])
  adapter.waitingForCover = vi.fn()
  await walkPost(adapter, url)
  expect(adapter.pause).not.toHaveBeenCalled()
  expect(adapter.waitingForCover).not.toHaveBeenCalled()
  await expect(walkPost(driver([{ asset: null }]), url)).rejects.toThrow(
    'no supported CDN',
  )
})

it('bounds missing-video-cover checks and reports incomplete traversal without moving past the video', async () => {
  const adapter = driver([
    image(1),
    { asset: null, videoPresent: true },
    image(3),
  ])
  const result = await walkPost(adapter, url)
  expect(result.assets).toHaveLength(1)
  expect(result.reachedEnd).toBe(false)
  expect(result.reason).toContain('within the playback wait limit')
  expect(adapter.next).toHaveBeenCalledOnce()
  expect(adapter.pause).toHaveBeenCalledTimes(91)
})

it('honors stop, post changes, restrictions and slide changes while waiting for a cover', async () => {
  for (const [change, message] of [
    [{ postUrl: 'https://www.instagram.com/p/OTHER/' }, 'left the paired post'],
    [{ restriction: true }, 'restriction'],
    [{ slideKey: 1 }, 'slide changed'],
    [null, 'stopped by you'],
  ]) {
    const adapter = driver([{ asset: null, videoPresent: true, slideKey: 0 }])
    const original = adapter.snapshot
    let reads = 0
    adapter.snapshot = vi.fn(async () => {
      const s = await original()
      if (++reads === 1) return s
      if (!change) throw Error('Capture stopped by you.')
      return { ...s, ...change }
    })
    await expect(walkPost(adapter, url)).rejects.toThrow(message)
    expect(adapter.next).not.toHaveBeenCalled()
    expect(adapter.snapshot).toHaveBeenCalledTimes(2)
  }
})

it('detects a visible video without an image or labelled player in the actual DOM helper', () => {
  const box = {
    left: 0,
    top: 0,
    right: 400,
    bottom: 500,
    width: 400,
    height: 500,
  }
  const main = {
    querySelectorAll: () => [],
    innerText: '',
    parentElement: null,
    getBoundingClientRect: () => box,
  }
  const controls = []
  const root = {
    parentElement: main,
    getBoundingClientRect: () => box,
    matches: () => false,
    querySelectorAll: (selector) =>
      selector === 'video'
        ? [video]
        : selector === 'button,[role="button"],[aria-label]'
          ? controls
          : [],
    querySelector: () => null,
  }
  const video = {
    paused: false,
    ended: false,
    parentElement: root,
    getBoundingClientRect: () => box,
    matches: (selector) => selector === 'video',
    getAttribute: () => null,
    closest: () => null,
  }
  const page = {
    location: { href: url },
    innerWidth: 1000,
    innerHeight: 1000,
    getComputedStyle: () => ({
      display: 'block',
      visibility: 'visible',
      overflowX: 'visible',
      overflowY: 'visible',
    }),
    document: {
      querySelector: (selector) => (selector === 'main' ? main : null),
      querySelectorAll: (selector) =>
        selector === '[aria-label="Video player"],video' ? [video] : [],
    },
  }
  runInNewContext(
    readFileSync(
      new URL('../extensions/instagram-capture/dom.js', import.meta.url),
      'utf8',
    ),
    page,
  )
  const snapshot = page.personalLibraryCapture.snapshot()
  expect(snapshot.videoPresent).toBe(true)
  expect(snapshot.image).toBeNull()
  expect(snapshot.postUrl).toBe(url)
  expect(snapshot.videoPlaying).toBe(true)
  expect(snapshot.hasNext).toBe(false)
  const control = (name) => ({
    getBoundingClientRect: () => box,
    getAttribute: (key) => (key === 'aria-label' ? name : null),
    closest() {
      return this
    },
    click: vi.fn(),
  })
  controls.push(control('Next'), control('Go back'))
  video.paused = true
  video.ended = true
  const ended = page.personalLibraryCapture.snapshot()
  expect(ended.videoPlaying).toBe(false)
  expect(ended.videoEnded).toBe(true)
  expect(ended.hasNext).toBe(true)
  expect(ended.hasPrevious).toBe(true)
  page.personalLibraryCapture.step('next')
  expect(controls[0].click).toHaveBeenCalledOnce()
  page.personalLibraryCapture.step('previous')
  expect(controls[1].click).toHaveBeenCalledOnce()
  // The cover is a sibling of the player, not a descendant.
  const coverUrl =
    'https://scontent.cdninstagram.com/cover.jpg?stp=dst-jpg_e35_tt6'
  const cover = {
    naturalWidth: 1440,
    parentElement: root,
    getBoundingClientRect: () => box,
    closest: () => null,
    getAttribute: (key) => (key === 'src' ? coverUrl : ''),
  }
  const player = {
    parentElement: root,
    getBoundingClientRect: () => box,
    closest: () => null,
    matches: () => false,
    querySelector: (key) => (key === 'video' ? video : null),
  }
  const previousQuery = root.querySelectorAll
  root.querySelectorAll = (selector) =>
    selector === '[aria-label="Video player"]'
      ? [player]
      : selector === 'img'
        ? [cover]
        : previousQuery(selector)
  page.document.querySelectorAll = (selector) =>
    selector === '[aria-label="Video player"],video' ? [player, video] : []
  expect(page.personalLibraryCapture.snapshot().image.src).toBe(coverUrl)
  const childUrl =
    'https://scontent.cdninstagram.com/immediate-cover.jpg?stp=dst-jpg_e35_tt6'
  player.children = [
    {
      ...cover,
      tagName: 'IMG',
      getAttribute: (key) => (key === 'src' ? childUrl : ''),
    },
  ]
  expect(page.personalLibraryCapture.snapshot().image.src).toBe(childUrl)
})

it('rechecks navigation after video playback stops even when a cover was already exposed', async () => {
  const adapter = driver([image(1), image(2), image(3)])
  const original = adapter.snapshot
  let videoReads = 0
  adapter.snapshot = vi.fn(async () => {
    const s = await original()
    if (!adapter.next.mock.calls.length) {
      videoReads++
      return {
        ...s,
        videoPresent: true,
        videoPlaying: videoReads < 3,
        videoEnded: videoReads >= 3,
        hasNext: videoReads >= 4,
      }
    }
    return s
  })
  const result = await walkPost(adapter, url)
  expect(videoReads).toBe(4)
  expect(result.assets.map((x) => x.slide)).toEqual([0, 1, 2])
  expect(result.reachedEnd).toBe(true)
  expect(adapter.next).toHaveBeenCalledTimes(2)
})

it('bounds actual playback waits and reports paused unfinished playback immediately', async () => {
  for (const videoPlaying of [true, false]) {
    const adapter = driver([
      { ...image(1), videoPresent: true, videoPlaying, videoEnded: false },
    ])
    const result = await walkPost(adapter, url)
    expect(result.reachedEnd).toBe(false)
    expect(result.reason).toContain(
      videoPlaying ? 'within the playback wait limit' : 'Video is paused',
    )
    expect(result.assets).toHaveLength(1)
    expect(adapter.pause).toHaveBeenCalledTimes(videoPlaying ? 90 : 0)
    expect(adapter.next).not.toHaveBeenCalled()
  }
})

it('prefers a post image over small stp thumbnails without rewriting signed URLs', () => {
  const thumb =
    'https://scontent.cdninstagram.com/thumb.jpg?stp=dst-jpg_s150x150_tt6&oh=thumb'
  const full =
    'https://scontent.cdninstagram.com/full.jpg?stp=dst-jpegr_e35_tt6&oh=original'
  expect(bestImage(thumb, `${thumb} 150w, ${full} 1440w`)).toBe(full)
  expect(bestImage(thumb)).toBe(null)
})

it('polls the rendered page at 20-second intervals beyond one minute using loaded video duration', async () => {
  const adapter = driver([
    {
      asset: null,
      videoPresent: true,
      videoDuration: 160,
      videoPlaying: true,
      videoEnded: false,
    },
  ])
  let reads = 0
  adapter.snapshot = vi.fn(async () => ({
    postUrl: url,
    signature: 'video-slide',
    slideKey: 0,
    videoPresent: true,
    videoDuration: 160,
    videoPlaying: ++reads < 7,
    videoEnded: reads >= 7,
    hasNext: false,
    hasPrevious: false,
    asset: reads >= 7 ? { ...image(1).asset, kind: 'video-cover' } : null,
  }))
  const result = await walkPost(adapter, url)
  expect(result.reachedEnd).toBe(true)
  expect(adapter.pause.mock.calls.every((args) => args[0] === 20000)).toBe(true)
  expect(adapter.pause.mock.calls.length).toBeGreaterThan(3)
  expect(result.assets[0].kind).toBe('video-cover')
})

function renderedFixture() {
  function element(tag, attrs = {}, width = 400, height = 500) {
    const el = {
      tagName: tag.toUpperCase(),
      parentElement: null,
      children: [],
      naturalWidth: tag === 'img' ? 1440 : 0,
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        right: width,
        bottom: height,
        width,
        height,
      }),
      getAttribute: (key) => attrs[key] ?? null,
      matches(selector) {
        return selector === '[aria-label="Video player"]'
          ? attrs['aria-label'] === 'Video player'
          : selector === tag
      },
      contains(child) {
        return child === this || this.children.some((c) => c.contains(child))
      },
      closest(selector) {
        if (this.matches(selector)) return this
        return this.parentElement?.closest(selector) ?? null
      },
      querySelectorAll(selector) {
        return this.children.flatMap((c) => [
          ...(selector === 'button,[role="button"],[aria-label]'
            ? c.getAttribute('aria-label')
              ? [c]
              : []
            : c.matches(selector)
              ? [c]
              : []),
          ...c.querySelectorAll(selector),
        ])
      },
      querySelector(selector) {
        return this.querySelectorAll(selector)[0] ?? null
      },
      append(child) {
        child.parentElement = this
        this.children.push(child)
        return child
      },
    }
    return el
  }
  const root = element('article', {}, 1000, 800)
  const page = {
    location: { href: url },
    innerWidth: 1200,
    innerHeight: 900,
    getComputedStyle: () => ({
      display: 'block',
      visibility: 'visible',
      overflowX: 'visible',
      overflowY: 'visible',
    }),
    document: {
      querySelector: () => null,
      querySelectorAll: (selector) => (selector === 'article' ? [root] : []),
    },
  }
  return {
    element,
    root,
    page,
    snapshot() {
      runInNewContext(
        readFileSync(
          new URL('../extensions/instagram-capture/dom.js', import.meta.url),
          'utf8',
        ),
        page,
      )
      return page.personalLibraryCapture.snapshot()
    },
  }
}
it('a static image inside a Video player wrapper is not actual playback and never waits', async () => {
  const f = renderedFixture(),
    player = f.root.append(f.element('div', { 'aria-label': 'Video player' }))
  player.append(
    f.element('img', {
      src: 'https://scontent.cdninstagram.com/static.jpg?stp=dst-jpg_e35_tt6',
    }),
  )
  const s = f.snapshot()
  expect(s.videoPresent).toBe(false)
  expect(s.videoPlaying).toBe(false)
  const adapter = driver([
    { ...s, asset: { url: s.image.src, kind: s.image.kind } },
  ])
  const result = await walkPost(adapter, url)
  expect(adapter.pause).not.toHaveBeenCalled()
  expect(result.reachedEnd).toBe(true)
  expect(result.assets).toHaveLength(1)
})
it('another slide video cannot trigger a playback wait or replace the active static image', async () => {
  const f = renderedFixture(),
    photoSlide = f.root.append(f.element('li')),
    videoSlide = f.root.append(f.element('li', {}, 200, 250))
  const img = photoSlide.append(
    f.element('img', {
      src: 'https://scontent.cdninstagram.com/static.jpg?stp=dst-jpg_e35_tt6',
    }),
  )
  const player = videoSlide.append(
    f.element('div', { 'aria-label': 'Video player' }, 200, 250),
  )
  const video = player.append(f.element('video', {}, 200, 250))
  video.paused = false
  video.ended = false
  video.duration = 1200
  const s = f.snapshot()
  expect(s.videoPresent).toBe(false)
  expect(s.image.src).toBe(img.getAttribute('src'))
  const adapter = driver([
    { ...s, asset: { url: s.image.src, kind: s.image.kind } },
  ])
  await walkPost(adapter, url)
  expect(adapter.pause).not.toHaveBeenCalled()
})
it('an available video cover and Next control advance immediately rather than waiting for playback', async () => {
  const adapter = driver([
    { ...image(1), videoPresent: true, videoPlaying: true, videoEnded: false },
    image(2),
  ])
  const result = await walkPost(adapter, url)
  expect(result.assets).toHaveLength(2)
  expect(adapter.pause).toHaveBeenCalledTimes(1)
  expect(adapter.pause).toHaveBeenCalledWith()
})

it('a hidden video element does not turn its visible static image into a playback wait', () => {
  const f = renderedFixture(),
    player = f.root.append(f.element('div', { 'aria-label': 'Video player' }))
  player.append(
    f.element('img', {
      src: 'https://scontent.cdninstagram.com/static.jpg?stp=dst-jpg_e35_tt6',
    }),
  )
  const hidden = player.append(f.element('video', {}, 0, 0))
  hidden.paused = true
  hidden.ended = false
  const s = f.snapshot()
  expect(s.videoPresent).toBe(false)
  expect(s.image.src).toContain('static.jpg')
})

it('does not accept larger resized renditions as uncropped originals', () => {
  for (const stp of [
    'dst-jpg_s640x640_tt6',
    'dst-jpg_s1080x1350_tt6',
    'dst-jpg_p1440x1440_tt6',
    'dst-jpg_e35_tt6&stp=s640x640',
  ]) {
    const resized = `https://scontent.cdninstagram.com/photo.jpg?stp=${stp}&oh=signed`
    const full =
      'https://scontent.cdninstagram.com/photo.jpg?stp=dst-jpegr_e35_tt6&oh=original'
    expect(bestImage(resized)).toBe(null)
    expect(bestImage(resized, `${resized} 2000w, ${full} 1440w`)).toBe(full)
  }
})

it('samples helper navigation pauses between six and ten seconds', () => {
  expect(navigationPauseMs(() => 0)).toBe(6000)
  expect(navigationPauseMs(() => 0.5)).toBe(8000)
  expect(navigationPauseMs(() => 0.999999)).toBe(10000)
  expect(navigationPauseMs(() => 1)).toBe(10000)
})

it('reveals the active video and then presses play without pausing existing playback', () => {
  const f = renderedFixture()
  const video = f.root.append(f.element('video'))
  video.paused = true
  video.ended = false
  let revealed = false
  video.click = vi.fn(() => {
    revealed = true
  })
  const play = f.root.append(
    f.element('div', { role: 'button', 'aria-label': 'Press to play' }),
  )
  play.click = vi.fn(() => {
    video.paused = false
  })
  const query = f.root.querySelectorAll.bind(f.root)
  f.root.querySelectorAll = (selector) =>
    selector === '[aria-label="Press to play"], [aria-label="Play button icon"]'
      ? [play]
      : query(selector)
  f.page.getComputedStyle = (el) => ({
    display: 'block',
    visibility: 'visible',
    overflowX: 'visible',
    overflowY: 'visible',
    opacity: el === play && !revealed ? '0' : '1',
  })
  f.snapshot()
  expect(f.page.personalLibraryCapture.activate()).toBe('reveal')
  expect(video.click).toHaveBeenCalledOnce()
  expect(f.page.personalLibraryCapture.activate()).toBe('play')
  expect(play.click).toHaveBeenCalledOnce()
  expect(f.page.personalLibraryCapture.activate()).toBeNull()
  expect(play.click).toHaveBeenCalledOnce()
})
it('reads split caption paragraphs without including the author/time wrapper', () => {
  const f = renderedFixture()
  f.root.append(
    f.element('img', {
      src: 'https://scontent-iad6-1.cdninstagram.com/photo.jpg',
    }),
  )
  const wrapper = f.root.append(f.element('span'))
  wrapper.innerText = 'chef\n1w\nRecipe\n\nIngredients\nRice #food'
  const caption = wrapper.append(f.element('span'))
  caption.innerText = 'Recipe\n\nIngredients\nRice #food'
  caption.append(f.element('br'))
  const query = f.root.querySelectorAll.bind(f.root)
  f.root.querySelectorAll = (selector) =>
    selector === 'h1, [role="button"] [dir="auto"], span'
      ? [wrapper, caption]
      : query(selector)
  expect(f.snapshot().caption).toBe(caption.innerText)
})
it('treats plural Reels routes as the same selected post', () => {
  expect(postId('https://www.instagram.com/reels/CAROUSEL/')).toBe(postId(url))
})
