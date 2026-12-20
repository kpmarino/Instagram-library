import { it, expect } from 'vitest'
import { determineRetrieval } from '../src/domain/media/retrieval'
const base = {
  imageSlides: [] as number[],
  videoSlides: [] as number[],
  visitedSlides: 1,
  expectedSlides: 0,
  knownVideo: false,
  reel: false,
  reachedEnd: true,
}
it('distinguishes images, image carousels, videos and mixed retrieval', () => {
  expect(determineRetrieval(base).objectType).toBe('unknown')
  expect(
    determineRetrieval({
      ...base,
      reel: true,
      videoSlides: [0],
      imageSlides: [1],
      visitedSlides: 2,
      carousel: true,
    }).objectType,
  ).toBe('mixed')
  expect(determineRetrieval({ ...base, imageSlides: [0] })).toMatchObject({
    objectType: 'image',
    imageMethod: 'download',
    videoMethod: 'none',
  })
  expect(
    determineRetrieval({ ...base, imageSlides: [0, 1], visitedSlides: 2 }),
  ).toMatchObject({
    objectType: 'carousel',
    traverseCarousel: true,
    videoMethod: 'none',
  })
  expect(determineRetrieval({ ...base, videoSlides: [0] })).toMatchObject({
    objectType: 'video',
    imageMethod: 'none',
    videoMethod: 'recording',
  })
  expect(
    determineRetrieval({
      ...base,
      videoSlides: [0],
      imageSlides: [1],
      visitedSlides: 2,
    }),
  ).toMatchObject({
    objectType: 'mixed',
    imageMethod: 'download',
    videoMethod: 'recording',
  })
  expect(
    determineRetrieval({
      ...base,
      imageSlides: [0],
      reel: true,
      knownVideo: true,
    }),
  ).toMatchObject({
    objectType: 'video',
    imageSlides: [],
    imageMethod: 'none',
    videoMethod: 'recording',
  })
})
