import { isUncroppedInstagramMediaUrl } from './source-info'
type Asset = {
  id: string
  role: string
  mimeType: string
  originalUrl: string | null
  disabledAt: Date | null
  disabledReason: string | null
}
export function captureCompleteness(
  item: {
    contentType: string | null
    originalUrl: string
    sourceMetadata: Record<string, unknown>
  },
  assets: Asset[],
  validImageIds: Set<string>,
) {
  const active = assets.filter((a) => !a.disabledAt)
  if (
    !active.length &&
    assets.length &&
    assets.every((a) =>
      ['owner-disabled', 'owner-archived'].includes(a.disabledReason ?? ''),
    )
  )
    return []
  const images = active.filter((a) => a.mimeType.startsWith('image/'))
  const full = images.filter(
    (a) =>
      a.role === 'source-image' &&
      isUncroppedInstagramMediaUrl(a.originalUrl ?? '') &&
      validImageIds.has(a.id),
  )
  const metadata = item.sourceMetadata
  const browser = metadata.browserCapture as
    { method?: string; reachedEnd?: boolean } | undefined
  const walk = metadata.carouselWalk as
    { reachedEnd?: boolean; assets?: { kind: string }[] } | undefined
  const completeBrowser =
    browser?.method === 'browser-cdn' && browser.reachedEnd === true
  const retrieval = metadata.retrieval as
    | {
        objectType?: string
        imageMethod?: string
        videoMethod?: string
        traverseCarousel?: boolean
      }
    | undefined
  const recordingOnly =
    retrieval?.objectType === 'video' &&
    retrieval.imageMethod === 'none' &&
    retrieval.videoMethod === 'recording' &&
    !retrieval.traverseCarousel
  const reasons: string[] = []
  const video =
    ['video', 'mixed'].includes(item.contentType ?? '') ||
    /\/(reels?|tv)\//.test(item.originalUrl) ||
    ['video-only', 'video-or-mixed', 'mixed'].includes(
      String(metadata.mediaClassification),
    )
  if (
    !recordingOnly &&
    !full.length &&
    !(
      video &&
      active.some((a) => a.mimeType.startsWith('video/')) &&
      !images.length
    )
  )
    reasons.push(
      images.length
        ? 'cropped-preview-or-no-validated-full-image'
        : 'missing-image',
    )
  if (images.some((a) => !validImageIds.has(a.id)))
    reasons.push('missing-or-invalid-image-file')
  if (
    !recordingOnly &&
    !completeBrowser &&
    (metadata.carouselNeedsBrowser ||
      Number(metadata.missingImages) > 0 ||
      walk?.reachedEnd === false)
  )
    reasons.push('incomplete-carousel')
  const expected = Number(metadata.carouselSlideCount) || 0
  // Slide positions may legitimately repeat a file, so use successful walk evidence
  // before comparing a distinct archived-file count with the slide count.
  if (
    !recordingOnly &&
    !completeBrowser &&
    walk?.reachedEnd !== true &&
    expected > full.length
  )
    reasons.push('missing-carousel-slides')
  if (video && !active.some((a) => a.mimeType.startsWith('video/')))
    reasons.push('video-recording-needed')
  return reasons
}
