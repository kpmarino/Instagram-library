import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { LibraryPage } from '../src/components/library/library-page'
it('server-renders the core interface and reserved gallery before client data arrives', () => {
  const html = renderToStaticMarkup(<LibraryPage />)
  expect(html).toContain('Personal Library')
  expect(html).toContain('Search saved links')
  expect(html).toContain('Loading account')
  expect(html).toContain('Loading capture queue')
  expect(html).toContain('aria-label="Loading gallery"')
  expect(html).toContain('Loading items…')
  expect(html).toContain('xl:grid-cols-3')
  expect(html).not.toContain('No saved links yet')
  expect(html).not.toContain('>0 items<')
  expect(html).not.toContain('Archived preview')
})
