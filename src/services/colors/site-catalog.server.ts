import { request as httpsRequest } from 'node:https'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { load } from 'cheerio'
import { LibraryInputError } from '../library/collections.server'
export type SiteSwatch = {
  name: string
  productUrl: string
  imageUrl: string | null
  color: string | null
  images?: string[]
}
export function publicCatalogUrl(raw: string) {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    throw new LibraryInputError('Use a public HTTPS catalog URL.')
  }
  if (
    u.protocol !== 'https:' ||
    u.username ||
    u.password ||
    (u.port && u.port !== '443') ||
    isIP(u.hostname) ||
    !u.hostname.includes('.') ||
    /(^|\.)(instagram\.com|localhost|local|internal)$/.test(u.hostname)
  )
    throw new LibraryInputError(
      'Use a public HTTPS product catalog, without credentials or custom ports.',
    )
  return u
}
export function publicIpv4(address: string) {
  if (isIP(address) !== 4) return false
  const [a, b, c] = address.split('.').map(Number)
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  )
}
// Resolve once and pin the validated public address into the actual TLS connection.
// Every redirect is validated/resolved independently; no credentials, retries or browser automation.
export async function readCatalogResource(
  raw: string,
  limit = 2 * 1024 * 1024,
  redirects = 0,
): Promise<{ bytes: Buffer; mime: string; url: string }> {
  const u = publicCatalogUrl(raw)
  const addresses = await lookup(u.hostname, { all: true, family: 4 })
  if (!addresses.length || addresses.some((x) => !publicIpv4(x.address)))
    throw new LibraryInputError(
      'Catalog URLs must resolve only to public IPv4 addresses.',
    )
  const response = await new Promise<{
    bytes: Buffer
    mime: string
    location?: string
    status: number
  }>((resolve, reject) => {
    const req = httpsRequest(
      u,
      {
        method: 'GET',
        headers: {
          'User-Agent': 'PersonalLibrary/0.1 catalog-import',
          Accept: 'text/html,image/png,image/jpeg,image/webp',
        },
        signal: AbortSignal.timeout(20000),
        lookup: ((_hostname: any, _options: any, cb: any) => {
          if (_options.all)
            cb(null, [{ address: addresses[0].address, family: 4 }])
          else cb(null, addresses[0].address, 4)
        }) as any,
      },
      (res) => {
        const status = res.statusCode ?? 500
        if ([301, 302, 303, 307, 308].includes(status)) {
          res.resume()
          resolve({
            bytes: Buffer.alloc(0),
            mime: '',
            location: res.headers.location,
            status,
          })
          return
        }
        if (status !== 200) {
          res.resume()
          reject(
            new LibraryInputError(
              `Catalog returned HTTP ${status}; no automatic retry.`,
            ),
          )
          return
        }
        if (Number(res.headers['content-length'] ?? 0) > limit) {
          res.destroy()
          reject(new LibraryInputError('Catalog resource is too large.'))
          return
        }
        const chunks: Buffer[] = []
        let size = 0
        res.on('data', (chunk: Buffer) => {
          size += chunk.length
          if (size > limit) {
            res.destroy()
            reject(new LibraryInputError('Catalog resource is too large.'))
          } else chunks.push(chunk)
        })
        res.on('end', () =>
          resolve({
            bytes: Buffer.concat(chunks),
            mime: (res.headers['content-type'] ?? '').split(';')[0],
            status,
          }),
        )
        res.on('error', reject)
      },
    )
    req.on('error', reject)
    req.end()
  })
  if (response.location) {
    if (redirects >= 2)
      throw new LibraryInputError('Too many catalog redirects.')
    return readCatalogResource(
      new URL(response.location, u).href,
      limit,
      redirects + 1,
    )
  }
  return { ...response, url: u.href }
}
export function parseSiteCatalog(html: string, base: string) {
  const u = publicCatalogUrl(base),
    $ = load(html)
  const absolute = (value: string | undefined): string | null => {
    try {
      return value ? publicCatalogUrl(new URL(value, u).href).href : null
    } catch {
      return null
    }
  }
  const swatches: SiteSwatch[] = []
  const seen = new Set<string>()
  // Shopify product cards: first image only, never the hover/alternate image.
  const cards = $(
    '.product-grid .grid__item, [data-product-card], .product-card',
  )
  cards.each((_, element) => {
    if (swatches.length >= 100) return
    const card = $(element),
      heading = card.find('h3 a[href], h2 a[href]').first(),
      anchor = heading.length
        ? heading
        : card.find('a[href*="/products/"]').first(),
      productUrl = absolute(anchor.attr('href'))
    const name = (
      anchor.text().trim() ||
      card.find('img').first().attr('alt') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .slice(0, 200)
    if (!productUrl || !name || seen.has(productUrl)) return
    seen.add(productUrl)
    const img = card.find('img').first()
    const color = card.attr('data-hex') ?? card.attr('data-color') ?? null
    const images = [
      ...new Set(
        card
          .find('img')
          .map((_, image) =>
            absolute($(image).attr('src') ?? $(image).attr('data-src')),
          )
          .get()
          .filter((value): value is string => !!value),
      ),
    ].slice(0, 20)
    swatches.push({
      name,
      productUrl,
      imageUrl: absolute(img.attr('src') ?? img.attr('data-src')),
      images,
      color: color && /^#[\da-f]{6}$/i.test(color) ? color : null,
    })
  })
  const groups: { name: string; url: string }[] = []
  const keys = new Set<string>()
  const isDndIndex =
    u.hostname.endsWith('dndgel.com') &&
    u.pathname.endsWith('/dnd-duo') &&
    u.searchParams.get('view') === 'collections'
  $('a[href*="/collections/"]').each((_, element) => {
    let name = $(element).text().trim().replace(/\s+/g, ' ')
    if (
      isDndIndex &&
      $(element).parents('main').length &&
      name &&
      !/^All /i.test(name) &&
      !/^DND /i.test(name)
    )
      name = `DND ${name}`
    const url = absolute($(element).attr('href'))
    if (
      name &&
      url &&
      new URL(url).hostname === u.hostname &&
      !keys.has(url) &&
      (/^DND /.test(name) || !u.hostname.endsWith('dndgel.com'))
    ) {
      keys.add(url)
      groups.push({ name: name.slice(0, 100), url })
    }
  })
  const filters: { name: string; value: string }[] = []
  const fkeys = new Set<string>()
  $('input[name^="filter"]').each((_, x) => {
    const name = $(x).attr('name')!,
      value = $(x).attr('value') ?? '',
      key = name + '=' + value
    if (value && !fkeys.has(key)) {
      fkeys.add(key)
      filters.push({ name, value })
    }
  })
  const next = absolute(
    $('a[rel="next"],a[aria-label*="Next"]').first().attr('href'),
  )
  const collectionIndexUrl = absolute(
    $('a[href]')
      .filter((_, e) => $(e).text().trim() === 'All Collections')
      .first()
      .attr('href'),
  )
  return {
    collectionIndexUrl:
      collectionIndexUrl && new URL(collectionIndexUrl).origin === u.origin
        ? collectionIndexUrl
        : null,
    url: u.href,
    swatches,
    groups: groups.slice(0, 100),
    filters: filters.slice(0, 100),
    nextUrl: next && new URL(next).origin === u.origin ? next : null,
    notice:
      'One page only. Review the first product images before import. Colors extracted from images are approximate; filters and linked collections are source categories, not inferred memberships.',
  }
}

export function colorCollectionGroups(
  groups: { name: string; url: string }[],
  brand: string,
) {
  return groups.filter(
    (x) =>
      !/(starter kit|swatch(es)?|gel tips|rhinestone|tools?)/i.test(x.name) &&
      (!/dnd/i.test(brand) || /^DND\s/i.test(x.name)),
  )
}
export function parseProductGallery(html: string, base: string) {
  const $ = load(html),
    u = publicCatalogUrl(base),
    images: { url: string; alt: string }[] = [],
    seen = new Set<string>()
  const add = (raw: string | undefined, alt = '') => {
    try {
      const url = raw ? publicCatalogUrl(new URL(raw, u).href).href : ''
      if (url && !seen.has(url) && images.length < 20) {
        seen.add(url)
        images.push({ url, alt: alt.slice(0, 200) })
      }
    } catch {}
  }
  $(
    'media-gallery img, .product__media img, [data-product-gallery] img, .product-gallery img',
  ).each((_, img) =>
    add($(img).attr('src') ?? $(img).attr('data-src'), $(img).attr('alt')),
  )
  if (!images.length)
    $('script[type="application/ld+json"]').each((_, script) => {
      try {
        const data = JSON.parse($(script).text())
        for (const node of [
          ...(Array.isArray(data) ? data : [data]),
          ...(data['@graph'] ?? []),
        ]) {
          if (node['@type'] === 'Product')
            for (const img of Array.isArray(node.image)
              ? node.image
              : [node.image])
              add(typeof img === 'string' ? img : img?.url, node.name)
        }
      } catch {}
    })
  if (!images.length) add($('meta[property="og:image"]').attr('content'))
  return { url: u.href, images }
}
