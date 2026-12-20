import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { PostMetadata } from '../src/components/library/post-metadata'
const base = {
  id: 'post',
  canonicalUrl: 'https://www.instagram.com/p/POST/',
  notes: null,
  savedAt: '2026-10-09T12:00:00Z',
}
it('shows a caption once instead of repeating its automatically derived title', () => {
  const caption = 'A flower manicure.'
  const output = renderToStaticMarkup(
    <PostMetadata
      item={{ ...base, title: caption, caption, hashtags: ['nails'] }}
      onHashtag={() => {}}
    />,
  )
  expect(output.split(caption)).toHaveLength(2)
  expect(output).toContain('Object ID')
  expect(output).toContain('>post</dd>')
  expect(output).toContain('Description')
  expect(output).toContain('Hashtags')
  expect(output).toContain('Filter hashtag nails')
  expect(output).not.toContain('aria-label="Title"')
})
it('retains a distinct custom title and clear absent metadata states', () => {
  const output = renderToStaticMarkup(
    <PostMetadata
      item={{ ...base, title: 'My reference', caption: '' }}
      onHashtag={() => {}}
    />,
  )
  expect(output).toContain('My reference')
  expect(output).toContain('aria-label="Title"')
  expect(output).toContain('No description captured.')
  expect(output).toContain('No hashtags.')
  expect(output).toContain('Unfiled')
})
