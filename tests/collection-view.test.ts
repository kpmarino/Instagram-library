import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import {
  parseCollectionViews,
  instagramAuthorProfile,
} from '../src/domain/items/collection-view'
import { AuthorProfileLink } from '../src/components/library/author-profile-link'

it('restores independent collection views while discarding malformed settings', () => {
  const id = '5930e1c8-adc6-43fa-a359-c00d1ccc25b0'
  const views = {
    all: { groupBy: 'author', sort: 'title-asc' },
    [id]: { groupBy: 'month', sort: 'saved-asc' },
    unfiled: { groupBy: 'bad', sort: 'bad' },
    __proto__: {},
    unknown: { groupBy: 'author', sort: 'title-asc' },
  }
  expect(parseCollectionViews(JSON.stringify(views))).toEqual({
    all: views.all,
    [id]: views[id],
  })
  for (const value of ['broken', 'null', '[]', '"string"'])
    expect(parseCollectionViews(value)).toEqual({})
})
it('links only valid Instagram authors on a fixed profile origin', () => {
  expect(
    instagramAuthorProfile(
      ' @some.author_1 ',
      'https://www.instagram.com/p/ABC/',
    ),
  ).toBe('https://www.instagram.com/some.author_1/')
  for (const author of [null, '', '../accounts', 'https://evil.test', 'a?x=1'])
    expect(
      instagramAuthorProfile(author, 'https://instagram.com/p/ABC/'),
    ).toBeNull()
  expect(
    instagramAuthorProfile('author', 'https://instagram.com.evil.test/p/ABC/'),
  ).toBeNull()
  expect(
    instagramAuthorProfile('author', 'https://example.com/post'),
  ).toBeNull()
})
it('keeps profile links separate from collapse buttons and opens them safely in another tab', () => {
  const html = renderToStaticMarkup(
    createElement(AuthorProfileLink, {
      author: '@author',
      sourceUrl: 'https://www.instagram.com/p/ABC/',
    }),
  )
  expect(html).toContain('href="https://www.instagram.com/author/"')
  expect(html).toContain('target="_blank"')
  expect(html).toContain('rel="noopener noreferrer"')
  expect(html).toContain('Open @author on Instagram (new tab)')
  expect(
    renderToStaticMarkup(
      createElement(AuthorProfileLink, {
        author: null,
        sourceUrl: 'https://instagram.com/p/ABC/',
        iconOnly: true,
      }),
    ),
  ).toBe('')
})
