import { it, expect } from 'vitest'
import { parseBrowserSourceInfo } from '../src/domain/media/source-info'
const info = {
  url: 'https://www.instagram.com/creator/p/Ab123/',
  creator: 'creator',
  caption: 'A caption',
  capturedAt: '2026-10-09T20:00:00.000Z',
  method: 'browser-selected',
  completeness: 'visible-only',
}
it('matches username-prefixed and canonical post links without mixing posts', () => {
  expect(
    parseBrowserSourceInfo(info, 'https://www.instagram.com/p/Ab123/').sourceId,
  ).toBe('Ab123')
  expect(() =>
    parseBrowserSourceInfo(info, 'https://www.instagram.com/p/Different/'),
  ).toThrow()
  expect(() =>
    parseBrowserSourceInfo(
      { ...info, url: 'https://instagram.com.evil.example/p/Ab123/' },
      info.url,
    ),
  ).toThrow()
})
it('rejects credential URLs, unexpected metadata and unverified completeness', () => {
  expect(() =>
    parseBrowserSourceInfo(
      { ...info, url: 'https://password@www.instagram.com/p/Ab123/' },
      info.url,
    ),
  ).toThrow()
  expect(() =>
    parseBrowserSourceInfo({ ...info, completeness: 'complete' }, info.url),
  ).toThrow()
  expect(() =>
    parseBrowserSourceInfo(
      { ...info, title: 'overwrite user title' },
      info.url,
    ),
  ).toThrow()
})

it('accepts uncropped static transforms and rejects small thumbnail transforms', async () => {
  const { isUncroppedInstagramMediaUrl } =
    await import('../src/domain/media/source-info')
  const url = (stp: string) =>
    `https://scontent.cdninstagram.com/photo.jpg?stp=${stp}&oh=signed`
  expect(isUncroppedInstagramMediaUrl(url('dst-jpegr_e35_tt6'))).toBe(true)
  expect(isUncroppedInstagramMediaUrl(url('dst-jpg_e35_tt6'))).toBe(true)
  expect(isUncroppedInstagramMediaUrl(url('dst-jpg_s150x150_tt6'))).toBe(false)
  expect(
    isUncroppedInstagramMediaUrl(
      url('c288.0.864.864a_dst-jpg_e35_s640x640_tt6'),
    ),
  ).toBe(false)
})

it('rejects all explicit size transforms and checks repeated stp parameters', async () => {
  const { isUncroppedInstagramMediaUrl } =
    await import('../src/domain/media/source-info')
  for (const stp of [
    'dst-jpg_s640x640_tt6',
    'dst-jpg_s1080x1350_tt6',
    'dst-jpg_p1440x1440_tt6',
    'S2048x2048',
  ])
    expect(
      isUncroppedInstagramMediaUrl(
        `https://scontent.cdninstagram.com/photo.jpg?stp=${stp}`,
      ),
    ).toBe(false)
  expect(
    isUncroppedInstagramMediaUrl(
      'https://scontent.cdninstagram.com/photo.jpg?stp=dst-jpg_e35_tt6&stp=s640x640',
    ),
  ).toBe(false)
  expect(() =>
    parseBrowserSourceInfo(
      {
        ...info,
        method: 'browser-cdn',
        assets: [
          {
            url: 'https://scontent.cdninstagram.com/photo.jpg?stp=dst-jpg_s640x640_tt6',
            slide: 0,
            kind: 'image',
          },
        ],
      },
      info.url,
    ),
  ).toThrow('cropped')
})
