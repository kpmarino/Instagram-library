import { listItems } from '../src/services/library/items.server'
import { beforeAll, afterAll, it, expect, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { eq, and, sql } from 'drizzle-orm'
import sharp from 'sharp'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import {
  catalogMutation,
  catalogTick,
  catalogView,
  recoverCatalogWorker,
} from '../src/services/colors/catalog-import.server'
import {
  parseProductGallery,
  colorCollectionGroups,
} from '../src/services/colors/site-catalog.server'
import {
  catalogOptions,
  imageNumbers,
} from '../src/domain/colors/catalog-import'
import type { MediaStore } from '../src/services/media/storage.server'
const pg = new PGlite({ extensions: { vector } }),
  db = drizzle(pg, { schema }),
  database = db as unknown as ReturnType<typeof getDb>,
  actor = 'a'.repeat(64)
const root = 'https://www.dndgel.com/collections/dnd-duo',
  image = 'https://www.dndgel.com/dot-a.png',
  imageB = 'https://www.dndgel.com/dot-b.png',
  alt = 'https://www.dndgel.com/alternate.png',
  detailBlue = 'https://www.dndgel.com/detail-blue.png'
const stored = new Map<string, Uint8Array>()
const store: MediaStore = {
  bucket: 'private',
  put: vi.fn(async (key, bytes) => {
    stored.set(key, bytes)
  }),
  remove: vi.fn(async () => {}),
  get: vi.fn(async (_bucket, key) => ({
    body: new Response(Uint8Array.from(stored.get(key)!).buffer).body!,
  })),
}
let pink: Buffer, blue: Buffer
beforeAll(async () => {
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  pink = await sharp({
    create: {
      width: 64,
      height: 64,
      channels: 4,
      background: { r: 201, g: 130, b: 155, alpha: 1 },
    },
  })
    .png()
    .toBuffer()
  blue = await sharp({
    create: {
      width: 64,
      height: 64,
      channels: 4,
      background: { r: 30, g: 80, b: 120, alpha: 1 },
    },
  })
    .png()
    .toBuffer()
}, 30000)
afterAll(() => pg.close())
const card = (name: string, path: string, img: string) =>
  `<div data-product-card><h3><a href="/products/${path}">${name}</a></h3><img src="${img}"><img src="${alt}"></div>`
const read = vi.fn(async (url: string) => {
  if ([image, imageB, detailBlue].includes(url))
    return { bytes: url === image ? pink : blue, mime: 'image/png', url }
  let html = ''
  if (url === root)
    html =
      card('Pink #1', 'pink', image) +
      `<a href="/collections/sheer">DND Sheer Collection</a><a href="?view=collections">All Collections</a><a href="/collections/kits">DND Starter Kits</a><a rel="next" href="?page=2">Next</a>`
  else if (url === root + '?page=2') html = card('Blue #2', 'blue', imageB)
  else if (url === root + '?view=collections')
    html = '<main><a href="/collections/extra">Extra Collection</a></main>'
  else if (url.endsWith('/collections/extra'))
    html = card('Pink #1', 'pink', image)
  else if (url.endsWith('/collections/sheer'))
    html = card('Pink #1', 'pink', image)
  else if (url.endsWith('/collections/custom'))
    html = card('Pink #1', 'pink', image)
  else if (url.endsWith('/products/pink'))
    html = `<media-gallery><img src="${image}"><img src="${detailBlue}"></media-gallery>`
  else throw new Error('Unexpected network request: ' + url)
  return { bytes: Buffer.from(html), mime: 'text/html', url }
})
async function finish(id: string) {
  for (let n = 0; n < 30; n++) {
    await catalogTick(database, { read, store, pauseMs: 0 })
    const [job] = await db
      .select()
      .from(schema.catalogImports)
      .where(eq(schema.catalogImports.id, id))
    if (job.status === 'complete') return
    expect(job.status).not.toBe('paused')
  }
  throw new Error('Queue did not complete')
}
it('defaults to all collections and first image, with bounded custom positions and gallery ordering', () => {
  expect(catalogOptions.parse({})).toMatchObject({
    allCollections: true,
    imageSource: 'listing',
    imageIndices: [1],
    overrides: [],
  })
  expect(imageNumbers('2, 1, 2')).toEqual([2, 1])
  expect(() => imageNumbers('0')).toThrow()
  expect(() => imageNumbers('21')).toThrow()
  const gallery = parseProductGallery(
    `<media-gallery><img src="/a.png"><img src="/b.png"><img src="/a.png"><img src="http://private/a.png"></media-gallery>`,
    root,
  )
  expect(gallery.images.map((x) => x.url)).toEqual([
    'https://www.dndgel.com/a.png',
    'https://www.dndgel.com/b.png',
  ])
  expect(
    colorCollectionGroups(
      [
        { name: 'DND Sheer Collection', url: root },
        { name: 'DND Starter Kits', url: root },
        { name: 'DC Collection', url: root },
      ],
      'DND',
    ),
  ).toHaveLength(1)
})
it('imports every discovered color collection/page and reuses first images across memberships', async () => {
  const job = (await catalogMutation(
    database,
    'catalog-import-start',
    { name: 'DND', brand: 'DND', url: root },
    actor,
  )) as { id: string }
  await expect(
    catalogMutation(
      database,
      'catalog-import-start',
      { name: 'DND', brand: 'DND', url: root },
      actor,
    ),
  ).rejects.toThrow('active')
  await finish(job.id)
  const view = await catalogView(database)
  expect(view.imports[0].progress).toMatchObject({
    pages: 5,
    products: 4,
    pending: 0,
    skipped: 0,
  })
  const colors = await db.select().from(schema.colorSwatches)
  expect(colors.map((x) => x.hex).sort()).toEqual(['#1E5078', '#C9829B'].sort())
  expect(await db.select().from(schema.colorSetSwatches)).toHaveLength(4)
  expect(read.mock.calls.filter(([url]) => url === image)).toHaveLength(1)
  expect(
    read.mock.calls.some(([url]) => url === alt || url.includes('/products/')),
  ).toBe(false)
  expect(store.put).toHaveBeenCalledTimes(2)
})
it('repeat import preserves owner fields and reuses stored image bytes', async () => {
  const [item] = await db.select().from(schema.savedItems)
  await db
    .update(schema.savedItems)
    .set({
      title: 'Owner title',
      notes: 'Keep notes',
      manualHashtags: ['owner'],
    })
    .where(eq(schema.savedItems.id, item.id))
  read.mockClear()
  const job = (await catalogMutation(
    database,
    'catalog-import-start',
    { name: 'DND', brand: 'DND', url: root },
    actor,
  )) as { id: string }
  await finish(job.id)
  expect(read.mock.calls.some(([url]) => url.endsWith('.png'))).toBe(false)
  expect(await db.select().from(schema.colorSwatches)).toHaveLength(2)
  const [retained] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, item.id))
  expect(retained).toMatchObject({
    title: 'Owner title',
    notes: 'Keep notes',
    manualHashtags: ['owner'],
  })
})
it('product overrides fetch the detail gallery and archive selected alternate images', async () => {
  read.mockClear()
  const job = (await catalogMutation(
    database,
    'catalog-import-start',
    {
      name: 'Custom images',
      brand: 'DND',
      url: 'https://www.dndgel.com/collections/custom',
      options: {
        allCollections: false,
        overrides: [
          {
            productUrl: 'https://www.dndgel.com/products/pink',
            imageIndices: [2, 1],
          },
        ],
      },
    },
    actor,
  )) as { id: string }
  await finish(job.id)
  expect(
    read.mock.calls.filter(([url]) => url.endsWith('/products/pink')),
  ).toHaveLength(1)
  const [swatch] = await db
    .select()
    .from(schema.colorSwatches)
    .where(
      and(
        eq(schema.colorSwatches.name, 'Pink #1'),
        eq(schema.colorSwatches.hex, '#1E5078'),
      ),
    )
  expect(swatch.imageUrl).toBe(detailBlue)
  expect(
    (
      await db
        .select()
        .from(schema.archivedAssets)
        .where(eq(schema.archivedAssets.itemId, swatch.imageItemId!))
    ).length,
  ).toBeGreaterThanOrEqual(2)
})
it('access denial pauses without retries, and only explicit resume retries the failed request', async () => {
  const job = (await catalogMutation(
    database,
    'catalog-import-start',
    {
      name: 'Denied',
      brand: 'DND',
      url: 'https://www.dndgel.com/collections/denied',
    },
    actor,
  )) as { id: string }
  const denied = vi.fn(async () => {
    throw new Error('HTTP 429')
  })
  expect(await catalogTick(database, { read: denied, store, pauseMs: 0 })).toBe(
    'blocked',
  )
  expect(await catalogTick(database, { read: denied, store, pauseMs: 0 })).toBe(
    'idle',
  )
  expect(denied).toHaveBeenCalledTimes(1)
  const [state] = await db
    .select()
    .from(schema.catalogImports)
    .where(eq(schema.catalogImports.id, job.id))
  expect(state.status).toBe('paused')
  await catalogMutation(
    database,
    'catalog-import-control',
    { id: job.id, kind: 'resume' },
    actor,
  )
  await catalogTick(database, { read: denied, store, pauseMs: 0 })
  expect(denied).toHaveBeenCalledTimes(2)
  await catalogMutation(
    database,
    'catalog-import-control',
    { id: job.id, kind: 'cancel' },
    actor,
  )
})
it('pause/cancel never starts pending requests and recovery preserves cancelled jobs', async () => {
  const job = (await catalogMutation(
    database,
    'catalog-import-start',
    {
      name: 'Paused',
      brand: 'DND',
      url: 'https://www.dndgel.com/collections/paused',
    },
    actor,
  )) as { id: string }
  await catalogMutation(
    database,
    'catalog-import-control',
    { id: job.id, kind: 'pause' },
    actor,
  )
  const never = vi.fn()
  expect(await catalogTick(database, { read: never, store, pauseMs: 0 })).toBe(
    'idle',
  )
  expect(never).not.toHaveBeenCalled()
  await catalogMutation(
    database,
    'catalog-import-control',
    { id: job.id, kind: 'cancel' },
    actor,
  )
  await db
    .update(schema.catalogImportTasks)
    .set({ status: 'running' })
    .where(eq(schema.catalogImportTasks.importId, job.id))
  await recoverCatalogWorker(database)
  const [state] = await db
    .select()
    .from(schema.catalogImports)
    .where(eq(schema.catalogImports.id, job.id))
  expect(state.status).toBe('cancelled')
  await expect(
    catalogMutation(
      database,
      'catalog-import-start',
      {
        name: 'Bad',
        brand: 'DND',
        url: root,
        options: {
          overrides: [
            {
              productUrl: 'https://other.example/products/pink',
              imageIndices: [1],
            },
          ],
        },
      },
      actor,
    ),
  ).rejects.toThrow('catalog source')
})

it('allows only one source operation at a time across concurrent ticks', async () => {
  const job = (await catalogMutation(
    database,
    'catalog-import-start',
    {
      name: 'Concurrency',
      brand: 'DND',
      url: 'https://www.dndgel.com/collections/concurrency',
      options: { allCollections: false },
    },
    actor,
  )) as { id: string }
  let release!: () => void, started!: () => void
  const begun = new Promise<void>((resolve) => {
      started = resolve
    }),
    gate = new Promise<void>((resolve) => {
      release = resolve
    })
  const blocked = vi.fn(async (url: string) => {
    started()
    await gate
    return {
      url,
      mime: 'text/html',
      bytes: Buffer.from('<main>No product cards</main>'),
    }
  })
  const first = catalogTick(database, { read: blocked, store, pauseMs: 0 })
  await begun
  expect(
    await catalogTick(database, { read: blocked, store, pauseMs: 0 }),
  ).toBe('idle')
  expect(blocked).toHaveBeenCalledTimes(1)
  release()
  expect(await first).toBe('skipped')
  await catalogTick(database, { read: blocked, store, pauseMs: 0 })
  const state = (await catalogView(database)).imports.find(
    (x) => x.id === job.id,
  )!
  expect(state.progress.skipped).toBe(1)
  expect(state.issues[0].error).toContain('No supported')
})

it('keeps swatch references separate from library counts even when favorited', async () => {
  await db.insert(schema.savedItems).values({
    canonicalUrl: 'https://www.instagram.com/p/PERSONAL/',
    originalUrl: 'https://www.instagram.com/p/PERSONAL/',
    source: 'instagram',
    title: 'Personal inspiration',
  })
  const [unmarked] = await db
    .select()
    .from(schema.savedItems)
    .where(
      and(eq(schema.savedItems.source, 'local'), sql`coalesce(notes,'')=''`),
    )
    .limit(1)
  const before = await listItems(database, '', 0)
  expect(before.items.some((x) => x.id === unmarked.id)).toBe(false)
  expect(before.items.some((x) => x.title === 'Personal inspiration')).toBe(
    true,
  )
  await db
    .update(schema.savedItems)
    .set({ favorite: true })
    .where(eq(schema.savedItems.id, unmarked.id))
  const after = await listItems(database, '', 0)
  expect(after.items.some((x) => x.id === unmarked.id)).toBe(false)
  expect(after.totals.all).toBe(before.totals.all)
})
