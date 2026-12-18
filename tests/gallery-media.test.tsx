import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { PhotoCard } from '../src/components/library/photo-card'
import type { LinkItem } from '../src/components/library/link-dialog'
const base: LinkItem = {
  id: 'post',
  canonicalUrl: 'https://www.instagram.com/p/POST/',
  title: 'Reference',
  notes: null,
  savedAt: '2026-10-09T12:00:00Z',
}
function render(patch: Partial<LinkItem>) {
  return renderToStaticMarkup(
    <PhotoCard
      item={{ ...base, ...patch }}
      onDetails={() => {}}
      onEdit={() => {}}
      onMove={() => {}}
    />,
  )
}
it.each([
  { videoCount: 1, contentType: 'image' },
  { videoCount: 0, contentType: 'video' },
  { mediaClassification: 'mixed' },
  { mediaClassification: 'video-only' },
  { mediaClassification: 'video-or-mixed' },
])(
  'identifies known video posts even before a video file is saved: %j',
  (patch) => {
    expect(render(patch)).toContain('aria-label="Open video for Reference"')
  },
)
it.each(['image-only', 'unknown'])(
  'does not label %s posts as containing video',
  (mediaClassification) => {
    expect(
      render({ mediaClassification, contentType: 'image', videoCount: 0 }),
    ).not.toContain('aria-label="Open video for Reference"')
  },
)

import {
  MediaSlider,
  type MediaAsset,
} from '../src/components/library/media-slider'
const assets = ['image/jpeg', 'image/png', 'video/mp4'].map(
  (mimeType, position): MediaAsset => ({
    id: `asset-${position}`,
    mimeType,
    position,
    byteSize: 1024,
    disabledAt: null,
    disabledReason: null,
    role: 'original',
    altText: null,
    workflow: 'new',
  }),
)
function slider(preferVideo: boolean, media = assets) {
  return renderToStaticMarkup(
    <MediaSlider
      assets={media}
      item={base}
      busy={false}
      preferVideo={preferVideo}
      onSaved={() => {}}
      onError={() => {}}
      onBusy={() => {}}
      onMatch={() => {}}
    />,
  )
}
it('opens the first saved video and its file link for the video entry point', () => {
  const html = slider(true)
  expect(html).toContain('href="/api/media?asset=asset-2"')
  expect(html).toMatch(/aria-label="Video 3 of 3"[^>]*class=/)
  expect(html).not.toMatch(/aria-label="Video 3 of 3"[^>]*inert/)
})
it('keeps normal details on the first media file', () => {
  expect(slider(false)).toContain('href="/api/media?asset=asset-0"')
})
it('falls back to available media when video is known but not saved', () => {
  const html = slider(true, assets.slice(0, 2))
  expect(html).toContain('No saved video is available for this post yet.')
  expect(html).toContain('href="/api/media?asset=asset-0"')
})
