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
