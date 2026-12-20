import { beforeAll, afterAll, it, expect } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { eq } from 'drizzle-orm'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import { hashPassword } from '../src/services/auth/password.server'
import { handleLibrary } from '../src/services/auth/library-http.server'
const pg = new PGlite({ extensions: { vector } })
const db = drizzle(pg, { schema })
const database = () => db as unknown as ReturnType<typeof getDb>
const hash = hashPassword('collection-test')
let cookie = ''
let nails = ''
let other = ''
let id = ''
const missing = '00000000-0000-4000-8000-000000000000'
function request(
  body?: unknown,
  path = '',
  origin = 'https://library.example',
  auth = cookie,
) {
  return new Request(`https://library.example/api/library${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      cookie: auth,
      ...(body ? { 'content-type': 'application/json', origin } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}
const handle = (r: Request) => handleLibrary(r, database, hash)
beforeAll(async () => {
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  const r = await handle(
    request({ action: 'login', password: 'collection-test' }),
  )
  cookie = r.headers.get('set-cookie')!.split(';')[0]
}, 30000)
afterAll(() => pg.close())
it('requires authentication and same origin for collection creation and moves', async () => {
  for (const action of ['create-collection', 'move-item']) {
    expect(
      (
        await handle(
          request({ action, input: {} }, '', 'https://library.example', ''),
        )
      ).status,
    ).toBe(401)
    expect(
      (await handle(request({ action, input: {} }, '', 'https://evil.example')))
        .status,
    ).toBe(403)
  }
})
it('creates trimmed collections and rejects case collisions and empty names', async () => {
  const r = await handle(
    request({ action: 'create-collection', input: { name: '  Nails  ' } }),
  )
  expect(r.status).toBe(201)
  const body = await r.json()
  nails = body.collection.id
  expect(body.collection.name).toBe('Nails')
  expect(
    (
      await handle(
        request({ action: 'create-collection', input: { name: 'nAiLs' } }),
      )
    ).status,
  ).toBe(400)
  expect(
    (
      await handle(
        request({ action: 'create-collection', input: { name: ' ' } }),
      )
    ).status,
  ).toBe(400)
  other = (
    await (
      await handle(
        request({ action: 'create-collection', input: { name: 'Other' } }),
      )
    ).json()
  ).collection.id
})
it('files each new bulk link atomically and keeps duplicate placement and metadata', async () => {
  const text = 'https://example.org/nails-a\nhttps://example.org/nails-b'
  const report = await (
    await handle(request({ action: 'bulk-capture', text, collectionId: nails }))
  ).json()
  expect(report.counts.saved).toBe(2)
  const [item] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.canonicalUrl, 'https://example.org/nails-a'))
  id = item.id
  await db
    .update(schema.savedItems)
    .set({
      title: 'My title',
      notes: 'keep notes',
      caption: '#Nails #nails #nailart #matrix #nails_long #東京',
      creator: 'artist',
      archiveStatus: 'partial',
    })
    .where(eq(schema.savedItems.id, id))
  await db.insert(schema.archivedAssets).values({
    itemId: id,
    bucket: 'fixture',
    objectKey: 'fixture.jpg',
    mimeType: 'image/jpeg',
    role: 'original',
    byteSize: 10,
    sha256: 'a'.repeat(64),
  })
  const dup = await (
    await handle(request({ action: 'bulk-capture', text, collectionId: other }))
  ).json()
  expect(dup.counts.duplicate).toBe(2)
  const rows = await db.select().from(schema.itemCollections)
  expect(rows.every((r) => r.collectionId === nails)).toBe(true)
  expect(
    (
      await handle(
        request({
          action: 'bulk-capture',
          text: 'https://example.org/missing',
          collectionId: missing,
        }),
      )
    ).status,
  ).toBe(400)
  expect((await db.select().from(schema.savedItems)).length).toBe(2)
})
it('filters exact case-insensitive hashtags and combines them with collections and search', async () => {
  const listing = await (
    await handle(
      request(undefined, `?collection=${nails}&hashtag=NAILS&q=notes`),
    )
  ).json()
  expect(listing.items).toHaveLength(1)
  expect(listing.items[0].hashtags).toEqual([
    'matrix',
    'nailart',
    'nails',
    'nails_long',
    '東京',
  ])
  expect(listing.items[0].collections).toEqual([{ id: nails, name: 'Nails' }])
  expect(listing.items[0].previewAssetId).toBeTruthy()
  expect(listing.items[0].assetCount).toBe(1)
  expect(listing.items[0].videoCount).toBe(0)
  expect(
    listing.hashtags.find((h: { tag: string }) => h.tag === 'nails').count,
  ).toBe(1)
  expect(
    listing.collections.find((c: { id: string }) => c.id === nails).count,
  ).toBe(2)
  expect(listing.totals).toEqual({ all: 2, unfiled: 0 })
  const none = await (await handle(request(undefined, '?hashtag=nail'))).json()
  expect(none.items).toHaveLength(0)
  expect((await handle(request(undefined, '?collection=bad'))).status).toBe(400)
})
it('moves and unfiles atomically without changing media, caption, notes or saved time', async () => {
  const [before] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, id))
  expect(
    (
      await handle(
        request({ action: 'move-item', input: { id, collectionId: missing } }),
      )
    ).status,
  ).toBe(400)
  expect(
    (
      await db
        .select()
        .from(schema.itemCollections)
        .where(eq(schema.itemCollections.itemId, id))
    )[0].collectionId,
  ).toBe(nails)
  expect(
    (
      await handle(
        request({ action: 'move-item', input: { id, collectionId: other } }),
      )
    ).status,
  ).toBe(200)
  const moved = await (
    await handle(request(undefined, `?collection=${other}`))
  ).json()
  expect(moved.items[0].id).toBe(id)
  expect(
    (
      await handle(
        request({ action: 'move-item', input: { id, collectionId: null } }),
      )
    ).status,
  ).toBe(200)
  const unfiled = await (
    await handle(request(undefined, '?collection=unfiled'))
  ).json()
  expect(unfiled.items[0].id).toBe(id)
  const [after] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, id))
  expect(after).toEqual({ ...before, updatedAt: after.updatedAt })
  expect(after.updatedAt.getTime()).toBeGreaterThanOrEqual(
    before.updatedAt.getTime(),
  )
  expect((await db.select().from(schema.archivedAssets)).length).toBe(1)
})
