import { describe, it, expect } from 'vitest'
import { postVideoLinks } from '../src/domain/media/video-links'
const url = 'https://a.cdninstagram.com/video.mp4?oh=signed'
describe('post-bound video files', () => {
  it('finds media beneath a routing wrapper with the same post code', () => {
    expect(
      postVideoLinks(
        [
          JSON.stringify({
            code: 'POST',
            data: { code: 'POST', video_versions: [{ url }] },
          }),
        ],
        'POST',
      ),
    ).toEqual([{ url, slide: 0, hasAudio: false }])
  })
  it('ignores other posts and selects the exact signed default file', () => {
    expect(
      postVideoLinks(
        [
          JSON.stringify({
            data: [
              { code: 'OTHER', video_versions: [{ url }] },
              {
                code: 'POST',
                has_audio: true,
                video_versions: [
                  { type: 102, url: url + '&low=1' },
                  { type: 101, url },
                ],
              },
            ],
          }),
        ],
        'POST',
      ),
    ).toEqual([{ url, slide: 0, hasAudio: true }])
  })
  it('preserves video positions in mixed carousels without unrelated descendants', () => {
    expect(
      postVideoLinks(
        [
          JSON.stringify({
            code: 'POST',
            carousel_media: [
              { media_type: 1 },
              { has_audio: false, video_versions: [{ url }] },
            ],
            related: { video_versions: [{ url }] },
          }),
        ],
        'POST',
      ),
    ).toEqual([{ url, slide: 1, hasAudio: false }])
  })
  it('rejects playback segments and untrusted hosts', () => {
    for (const bad of [
      url + '&bytestart=0',
      'https://evil.test/video.mp4',
      'blob:https://www.instagram.com/id',
    ])
      expect(() =>
        postVideoLinks(
          [JSON.stringify({ code: 'POST', video_versions: [{ url: bad }] })],
          'POST',
        ),
      ).toThrow()
  })
  it('ignores malformed JSON and deduplicates repeated payloads', () => {
    const s = JSON.stringify({ code: 'POST', video_versions: [{ url }] })
    expect(postVideoLinks(['invalid', s, s], 'POST')).toHaveLength(1)
  })
})
