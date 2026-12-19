import { it, expect } from 'vitest'
import {
  publicCatalogUrl,
  publicIpv4,
  parseSiteCatalog,
} from '../src/services/colors/site-catalog.server'
it('rejects credential-bearing, literal/private and non-HTTPS catalog destinations', () => {
  for (const value of [
    'http://example.com',
    'https://127.0.0.1',
    'https://[::1]/',
    'https://example.com:8443',
    'https://user:secret@example.com',
    'https://www.instagram.com/p/x/',
    'https://test.local',
    'file:///tmp/x',
  ])
    expect(() => publicCatalogUrl(value)).toThrow()
  for (const address of [
    '127.0.0.1',
    '10.0.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.100.100.200',
    '172.31.0.1',
    '198.18.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '203.0.113.1',
    '2001:db8::1',
    '::ffff:127.0.0.1',
  ])
    expect(publicIpv4(address)).toBe(false)
  expect(publicIpv4('1.1.1.1')).toBe(true)
})
it('uses the first product image, deduplicates cards and separates DND collections from product-type filters', () => {
  const html = `<div class="product-grid"><div class="grid__item"><a href="/products/pink"><img alt="Alternate descriptive text" src="//www.dndgel.com/dot.png" /></a><h3><a href="/products/pink">Pink #1</a></h3><img src="//www.dndgel.com/dot.png"><img src="/alternate.png"></div><div class="grid__item"><h3><a href="/products/pink">Pink #1</a></h3></div></div><a href="/collections/sheer">DND Sheer Collection</a><a href="/collections/sheer">DND Sheer Collection</a><a href="https://other.example/collections/x">DND Other</a><input name="filter.v.type" value="Gel Polish Only"><a rel="next" href="?page=2">Next</a>`
  const x = parseSiteCatalog(html, 'https://www.dndgel.com/collections/dnd-duo')
  expect(x.swatches).toEqual([
    {
      name: 'Pink #1',
      productUrl: 'https://www.dndgel.com/products/pink',
      imageUrl: 'https://www.dndgel.com/dot.png',
      color: null,
      images: [
        'https://www.dndgel.com/dot.png',
        'https://www.dndgel.com/alternate.png',
      ],
    },
  ])
  expect(x.groups).toEqual([
    {
      name: 'DND Sheer Collection',
      url: 'https://www.dndgel.com/collections/sheer',
    },
  ])
  expect(x.filters).toEqual([
    { name: 'filter.v.type', value: 'Gel Polish Only' },
  ])
  expect(x.nextUrl).toBe('https://www.dndgel.com/collections/dnd-duo?page=2')
})
it('bounds product candidates and rejects unsafe image and pagination references', () => {
  const html =
    Array.from(
      { length: 120 },
      (_, n) =>
        `<div data-product-card><h3><a href="/products/${n}">Color ${n}</a></h3><img src="http://private.invalid/a.png"></div>`,
    ).join('') + `<a rel="next" href="https://other.example/page2">Next</a>`
  const x = parseSiteCatalog(html, 'https://example.com/collection')
  expect(x.swatches).toHaveLength(100)
  expect(x.swatches.every((s) => s.imageUrl === null)).toBe(true)
  expect(x.nextUrl).toBeNull()
})
