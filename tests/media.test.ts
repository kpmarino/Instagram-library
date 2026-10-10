import { beforeAll, afterAll, it, expect } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import { listItems } from '../src/services/library/items.server'
import { handleMedia } from '../src/services/media/http.server'
import { mediaType } from '../src/domain/media/files'
import type { MediaStore } from '../src/services/media/storage.server'
const pg = new PGlite({ extensions: { vector } })
const db = drizzle(pg, { schema })
const database = db as unknown as ReturnType<typeof getDb>
const token = 'a'.repeat(64),
  origin = 'https://library.example'
let itemId = ''
const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
const jpeg = Buffer.from(
  '000000186674797069736f6d0000020069736f6d69736f32',
  'hex',
)
const objects = new Map<string, Uint8Array>()
let failPut = false,
  puts = 0
const store: MediaStore = {
  bucket: 'private',
  async put(key, bytes) {
    puts++
    if (failPut) throw new Error('storage failure')
    objects.set(key, bytes)
  },
  async remove(key) {
    objects.delete(key)
  },
  async get(_bucket, key, range) {
    const bytes = objects.get(key)!
    return {
      body: new Blob([bytes as Uint8Array<ArrayBuffer>]).stream(),
      length: bytes.length,
      range: range ? 'bytes 0-13/14' : undefined,
    }
  },
}
function req(
  files?: Uint8Array[],
  expected?: string,
  options: { cookie?: string; origin?: string; asset?: string } = {},
) {
  const body = files ? new FormData() : undefined
  files?.forEach((bytes, index) =>
    body!.append(
      'files',
      new Blob([bytes as Uint8Array<ArrayBuffer>]),
      `file${index}`,
    ),
  )
  if (expected) body!.append('expectedCount', expected)
  return new Request(
    `${origin}/api/media?${options.asset ? `asset=${options.asset}` : `item=${itemId}`}`,
    {
      method: body ? 'POST' : 'GET',
      headers: {
        cookie: options.cookie ?? `library_session=${token}`,
        origin: options.origin ?? origin,
      },
      body,
    },
  )
}
const handle = (r: Request) => handleMedia(r, database, () => store)
beforeAll(async () => {
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  await db.insert(schema.ownerSessions).values({
    tokenHash: createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + 60000),
  })
  const [item] = await db
    .insert(schema.savedItems)
    .values({
      originalUrl: 'https://instagram.com/p/MediaTest/',
      canonicalUrl: 'https://instagram.com/p/MediaTest/',
      source: 'instagram',
      title: 'Preserve me',
      notes: 'Keep these notes',
    })
    .returning()
  itemId = item.id
}, 30000)
afterAll(async () => pg.close())
it('requires a private session and same origin before accepting media', async () => {
  expect((await handle(req(undefined, undefined, { cookie: '' }))).status).toBe(
    401,
  )
  expect(
    (await handle(req([png], undefined, { origin: 'https://evil.example' })))
      .status,
  ).toBe(403)
  expect(puts).toBe(0)
})
it('rejects active or disguised content before writing objects', async () => {
  expect(() =>
    mediaType(Buffer.from('<html>this is not a PNG</html>')),
  ).toThrow()
  expect(
    (await handle(req([Buffer.from('<svg>not an image</svg>')]))).status,
  ).toBe(400)
  expect(puts).toBe(0)
})
it('groups ordered files under one item and preserves metadata', async () => {
  const response = await handle(req([png, jpeg], '2'))
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    saved: 2,
    failed: 0,
    status: 'archived',
    assetCount: 2,
  })
  const listing = await (await handle(req())).json()
  expect(listing.assets.map((a: { mimeType: string }) => a.mimeType)).toEqual([
    'image/png',
    'video/mp4',
  ])
  expect(listing.assets.map((a: { position: number }) => a.position)).toEqual([
    0, 1,
  ])
  const [item] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, itemId))
  expect(item.title).toBe('Preserve me')
  expect(item.notes).toBe('Keep these notes')
})
it('keeps duplicate files once without a repeated storage write', async () => {
  const before = puts
  expect(await (await handle(req([png, jpeg], '2'))).json()).toMatchObject({
    saved: 0,
    duplicate: 2,
    status: 'archived',
  })
  expect(puts).toBe(before)
})
it('reports partial storage failure and keeps previously archived files', async () => {
  failPut = true
  const gif = Buffer.from('GIF89a' + '\0'.repeat(10))
  expect(await (await handle(req([gif], '3'))).json()).toMatchObject({
    saved: 0,
    failed: 1,
    status: 'partial',
    assetCount: 2,
  })
  failPut = false
  expect((await (await handle(req())).json()).assets).toHaveLength(2)
})
it('serves media privately and validates single byte ranges', async () => {
  const listing = await (await handle(req())).json()
  const asset = listing.assets[0].id
  const response = await handle(req(undefined, undefined, { asset }))
  expect(response.headers.get('content-type')).toBe('image/png')
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  expect(Buffer.from(await response.arrayBuffer())).toEqual(png)
  const invalid = req(undefined, undefined, { asset })
  invalid.headers.set('range', 'bytes=0-1,3-4')
  expect((await handle(invalid)).status).toBe(416)
  expect(
    (await handle(req(undefined, undefined, { asset, cookie: '' }))).status,
  ).toBe(401)
})

it('rejects inconsistent expected counts and too many files without storing them', async () => {
  const before = puts
  expect((await handle(req([png], '1'))).status).toBe(400)
  expect((await handle(req(Array(21).fill(png)))).status).toBe(400)
  expect(puts).toBe(before)
})
it('rejects oversized bodies before multipart parsing', async () => {
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(128 * 1024 * 1024 + 65537))
      controller.close()
    },
  })
  const request = new Request(`${origin}/api/media?item=${itemId}`, {
    method: 'POST',
    headers: {
      origin,
      cookie: `library_session=${token}`,
      'content-type': 'multipart/form-data; boundary=test',
    },
    body,
    duplex: 'half',
  } as RequestInit)
  expect((await handle(request)).status).toBe(413)
})
it('imports matching source details without editing owner metadata and remains partial', async () => {
  const request = req([png], '2')
  const body = await request.formData()
  body.set(
    'sourceInfo',
    JSON.stringify({
      url: 'https://www.instagram.com/creator/p/MediaTest/',
      creator: 'creator',
      caption: 'Captured caption',
      capturedAt: new Date().toISOString(),
      method: 'browser-selected',
      completeness: 'visible-only',
      restriction: 'sign-in-prompt',
    }),
  )
  const response = await handle(
    new Request(request.url, {
      method: 'POST',
      headers: { origin, cookie: `library_session=${token}` },
      body,
    }),
  )
  expect(response.status).toBe(200)
  expect((await response.json()).status).toBe('partial')
  const [item] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, itemId))
  expect(item.creator).toBe('creator')
  expect(item.caption).toBe('Captured caption')
  expect(item.title).toBe('Preserve me')
  expect(item.notes).toBe('Keep these notes')
})
it('rejects metadata from another post before any storage writes', async () => {
  const before = puts
  const request = req([png])
  const body = await request.formData()
  body.set(
    'sourceInfo',
    JSON.stringify({
      url: 'https://instagram.com/p/Other/',
      creator: 'creator',
      caption: 'Wrong post',
      capturedAt: new Date().toISOString(),
      method: 'browser-selected',
      completeness: 'visible-only',
    }),
  )
  expect(
    (
      await handle(
        new Request(request.url, {
          method: 'POST',
          headers: { origin, cookie: `library_session=${token}` },
          body,
        }),
      )
    ).status,
  ).toBe(400)
  expect(puts).toBe(before)
})

it('lists captured previews and searches source captions without changing owner fields', async () => {
  const result = await listItems(database, 'Captured caption', 0)
  expect(result.items).toHaveLength(1)
  const listing = await (await handle(req())).json()
  expect(result.items[0].previewAssetId).toBe(listing.assets[0].id)
  expect(result.items[0].creator).toBe('creator')
})
