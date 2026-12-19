import { describe, it, expect } from 'vitest'
import { ingestionInput, normalizeUrl } from '../src/domain/items/ingestion'
describe('URL capture', () => {
  it('canonicalizes Instagram post tracking links', () => {
    expect(
      normalizeUrl('http://m.instagram.com/reel/Ab_12/?igsh=abc#x'),
    ).toEqual({
      canonicalUrl: 'https://www.instagram.com/reel/Ab_12/',
      source: 'instagram',
      sourceId: 'Ab_12',
    })
  })
  it('preserves meaningful query parameters on generic URLs', () => {
    expect(
      normalizeUrl('https://example.org/article?id=5#section').canonicalUrl,
    ).toBe('https://example.org/article?id=5')
    expect(normalizeUrl('https://instagram.com.evil.test/p/ABC').source).toBe(
      'web',
    )
  })
  it.each([
    'javascript:alert(1)',
    'file:///tmp/x',
    'https://user:pass@example.org',
    'no-url',
  ])('rejects invalid capture %s', (url) => {
    expect(ingestionInput.safeParse({ url }).success).toBe(false)
  })
  it('rejects unknown fields and invalid dates', () => {
    expect(
      ingestionInput.safeParse({ url: 'https://example.org', owner: 'someone' })
        .success,
    ).toBe(false)
    expect(
      ingestionInput.safeParse({
        url: 'https://example.org',
        savedAt: 'yesterday',
      }).success,
    ).toBe(false)
  })
})

it.each(['p', 'reel', 'tv'])(
  'recognizes username-prefixed Instagram %s links',
  (kind) => {
    expect(
      normalizeUrl(
        `https://www.instagram.com/swaggy_nailbox/${kind}/DdAcvq5AZk5/?igsh=test`,
      ),
    ).toEqual({
      canonicalUrl: `https://www.instagram.com/${kind}/DdAcvq5AZk5/`,
      source: 'instagram',
      sourceId: 'DdAcvq5AZk5',
    })
    expect(
      normalizeUrl(
        `https://www.instagram.com/swaggy_nailbox/${kind}/DdAcvq5AZk5/`,
      ),
    ).toEqual(normalizeUrl(`https://www.instagram.com/${kind}/DdAcvq5AZk5/`))
  },
)
it('keeps Instagram profiles, foreign hosts and nonstandard ports out of post capture', () => {
  for (const url of [
    'https://www.instagram.com/swaggy_nailbox/',
    'https://instagram.com.evil.test/artist/p/ABC/',
    'https://www.instagram.com:444/artist/p/ABC/',
  ])
    expect(normalizeUrl(url).source).toBe('web')
})

it('normalizes plural Reels links to the existing singular canonical URL', () => {
  expect(
    normalizeUrl('https://www.instagram.com/reels/FOOD/').canonicalUrl,
  ).toBe('https://www.instagram.com/reel/FOOD/')
})
