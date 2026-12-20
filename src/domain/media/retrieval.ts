export function determineRetrieval(input: {
  imageSlides: number[]
  videoSlides: number[]
  visitedSlides: number
  expectedSlides: number
  knownVideo: boolean
  reel: boolean
  reachedEnd: boolean
  carousel?: boolean
}) {
  const video = input.knownVideo || input.videoSlides.length > 0
  const carousel =
    input.carousel || Math.max(input.visitedSlides, input.expectedSlides) > 1
  // A standalone Reel's cover is not a still slide. Observed carousel media
  // takes precedence over the URL form.
  const images = (!input.reel || carousel) && input.imageSlides.length > 0
  return {
    objectType: video
      ? images
        ? 'mixed'
        : 'video'
      : images
        ? carousel
          ? 'carousel'
          : 'image'
        : 'unknown',
    imageMethod: images ? 'download' : 'none',
    videoMethod: video ? 'recording' : 'none',
    coverMethod: video ? 'download-if-exposed' : 'none',
    traverseCarousel: carousel,
    videoSlides: input.videoSlides,
    imageSlides: input.reel && !carousel ? [] : input.imageSlides,
    traversalComplete: input.reachedEnd,
    evidence: 'active-dom' as const,
  }
}
