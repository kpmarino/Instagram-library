import { CaptureStopped } from './capture-issue'
import { isUncroppedInstagramMediaUrl } from './source-info'
export type CarouselAsset = {
  url: string
  kind: 'image' | 'video-cover'
  slide: number
}
export type CarouselSlide = {
  key: string
  hasNext: boolean
  hasPrevious: boolean
  videoPresent: boolean
  videoEnded?: boolean
  asset: Omit<CarouselAsset, 'slide'> | null
}
export type CarouselAdapter = {
  snapshot: (previous?: CarouselSlide) => Promise<CarouselSlide>
  step: (direction: 'next' | 'previous') => Promise<void>
  check: () => void
  visit?: (
    slide: CarouselSlide,
    position: number,
  ) => void | Promise<CarouselSlide | void>
}
export async function walkCarousel(
  adapter: CarouselAdapter,
  expectedSlides = 0,
) {
  const assets: CarouselAsset[] = []
  const videoSlides: number[] = []
  const imageSlides: number[] = []
  const seenAssets = new Set<string>()
  const seenSlides = new Set<string>()
  let visitedSlides = 0
  let reachedEnd = false
  let reason = ''
  let carousel = expectedSlides > 1
  const read = async (previous?: CarouselSlide) => {
    adapter.check()
    const slide = await adapter.snapshot(previous)
    carousel ||= slide.hasNext || slide.hasPrevious
    adapter.check()
    return slide
  }
  let current = await read()
  for (let count = 0; current.hasPrevious; count++) {
    if (count >= 19)
      throw new CaptureStopped(
        'Could not reach the first carousel slide within the 20-slide limit.',
        'incomplete',
      )
    await adapter.step('previous')
    const next = await read(current)
    if (next.key === current.key)
      throw new CaptureStopped(
        'Previous did not change the carousel slide.',
        'incomplete',
      )
    current = next
  }
  for (let slide = 0; slide < 20; slide++) {
    if (seenSlides.has(current.key)) {
      reason = 'Carousel navigation looped back to an earlier slide.'
      break
    }
    seenSlides.add(current.key)
    visitedSlides++
    const visited = await adapter.visit?.(current, slide)
    if (visited) current = visited
    if (current.videoPresent) videoSlides.push(slide)
    else if (current.asset) imageSlides.push(slide)
    const usable =
      current.asset && isUncroppedInstagramMediaUrl(current.asset.url)
    if (!usable && !current.videoPresent) {
      reason =
        'A carousel slide has no exposed uncropped image; no active video was detected.'
      break
    }
    if (usable && current.asset) {
      const url = new URL(current.asset.url)
      const identity = url.origin + url.pathname
      if (!seenAssets.has(identity)) {
        seenAssets.add(identity)
        assets.push({ ...current.asset, slide })
      }
    }
    if (!current.hasNext) {
      if (expectedSlides > visitedSlides)
        reason =
          'Carousel navigation ended before all known slides were visited.'
      else if (
        current.videoPresent &&
        current.videoEnded !== true &&
        !expectedSlides
      )
        reason =
          'Video detected; playback may hide additional carousel controls.'
      else reachedEnd = true
      break
    }
    if (slide === 19) {
      reason = 'The 20-slide limit was reached before the end.'
      break
    }
    await adapter.step('next')
    const next = await read(current)
    if (next.key === current.key) {
      reason =
        'Next did not change the carousel slide; collected images are retained.'
      break
    }
    current = next
  }
  return {
    assets,
    carousel,
    videoSlides,
    imageSlides,
    visitedSlides,
    reachedEnd,
    reason,
  }
}
