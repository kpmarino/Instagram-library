export type MediaClassification =
  'image-only' | 'video-only' | 'mixed' | 'video-or-mixed' | 'unknown'
export function classifyBrowserMedia(info: {
  method: string
  assets?: { kind: string }[]
  reachedEnd?: boolean
  visitedSlides?: number
}): MediaClassification {
  const images = info.assets?.some((a) => a.kind === 'image'),
    videos = info.assets?.some((a) => a.kind === 'video-cover')
  if (images && videos) return 'mixed'
  const complete = info.reachedEnd && info.visitedSlides === info.assets?.length
  if (videos) return complete ? 'video-only' : 'video-or-mixed'
  if (images && complete) return 'image-only'
  return info.method === 'recorded-playback' ? 'video-or-mixed' : 'unknown'
}
