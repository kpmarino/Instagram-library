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
    expect(render(patch)).toContain('aria-label="Contains video"')
  },
)
it.each(['image-only', 'unknown'])(
  'does not label %s posts as containing video',
  (mediaClassification) => {
    expect(
      render({ mediaClassification, contentType: 'image', videoCount: 0 }),
    ).not.toContain('aria-label="Contains video"')
  },
)
