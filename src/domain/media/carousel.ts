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
  visit?: (slide: CarouselSlide, position: number) => void
}
export async function walkCarousel(
  adapter: CarouselAdapter,
  expectedSlides = 0,
) {
  const assets: CarouselAsset[] = []
  const seenAssets = new Set<string>()
  const seenSlides = new Set<string>()
  let visitedSlides = 0
  let reachedEnd = false
  let reason = ''
  const read = async (previous?: CarouselSlide) => {
    adapter.check()
    const slide = await adapter.snapshot(previous)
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
    adapter.visit?.(current, slide)
    if (!current.asset || !isUncroppedInstagramMediaUrl(current.asset.url)) {
      reason = 'A carousel slide has no exposed uncropped image or video cover.'
      break
    }
    const url = new URL(current.asset.url)
    const identity = url.origin + url.pathname
    if (!seenAssets.has(identity)) {
      seenAssets.add(identity)
      assets.push({ ...current.asset, slide })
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
          'Video cover saved; playback may hide additional carousel controls.'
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
  return { assets, visitedSlides, reachedEnd, reason }
}
