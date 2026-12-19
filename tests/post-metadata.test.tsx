import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import {
  getPostHeading,
  PostMetadata,
} from '../src/components/library/post-metadata'
const base = {
  id: 'post',
  canonicalUrl: 'https://www.instagram.com/p/POST/',
  notes: null,
  savedAt: '2026-10-09T12:00:00Z',
}
it('shows a caption once instead of repeating its automatically derived title', () => {
  const caption = 'A flower manicure.'
  const item = {
    ...base,
    title: caption,
    caption,
    creator: 'studio',
    hashtags: ['nails'],
  }
  const { heading } = getPostHeading(item)
  const output = renderToStaticMarkup(
    <PostMetadata item={item} onHashtag={() => {}} />,
  )
  expect(heading).toBe('@studio')
  expect(output.split(caption)).toHaveLength(2)
  expect(output).toContain('Caption')
  expect(output).toContain('Hashtags')
  expect(output).toContain('Filter hashtag nails')
})
it('uses a custom title for the header and omits empty caption and hashtag sections', () => {
  const item = { ...base, title: 'My reference', caption: '' }
  const output = renderToStaticMarkup(
    <PostMetadata item={item} onHashtag={() => {}} />,
  )
  expect(getPostHeading(item).heading).toBe('My reference')
  expect(output).not.toContain('Caption')
  expect(output).not.toContain('Hashtags')
  expect(output).toContain('Unfiled')
})
