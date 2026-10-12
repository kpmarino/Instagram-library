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

it('pairs one post without owner cookies and rejects replay, foreign origins and wrong-post details', async () => {
  const { createBrowserPair, handleBrowserCapture } =
    await import('../src/services/media/browser-capture.server')
  const local = 'http://127.0.0.1:3001',
    extension = 'chrome-extension://' + 'a'.repeat(32)
  const pair = JSON.parse(
    (await createBrowserPair(database, { itemId }, 'owner', local)).pairing,
  )
  const form = () => {
    const f = new FormData()
    f.append('files', new Blob([png]), 'cdn.png')
    f.append(
      'sourceInfo',
      JSON.stringify({
        url: 'https://instagram.com/p/MediaTest/',
        creator: 'creator',
        caption: 'Captured caption #nails',
        capturedAt: new Date().toISOString(),
        method: 'browser-cdn',
        completeness: 'visible-only',
        assets: [
          {
            url: 'https://scontent.cdninstagram.com/full.png',
            slide: 0,
            kind: 'image',
          },
        ],
        visitedSlides: 1,
        reachedEnd: true,
      }),
    )
    return f
  }
  const upload = (origin = extension) =>
    new Request(`${local}/api/browser-capture`, {
      method: 'POST',
      headers: { origin, Authorization: `Bearer ${pair.token}` },
      body: form(),
    })
  expect(
    (
      await handleBrowserCapture(
        upload('https://evil.example'),
        database,
        () => store,
      )
    ).status,
  ).toBe(403)
  const preflight = await handleBrowserCapture(
    new Request(`${local}/api/browser-capture`, {
      method: 'OPTIONS',
      headers: { origin: extension },
    }),
    database,
    () => store,
  )
  expect(preflight.status).toBe(204)
  expect(preflight.headers.get('access-control-allow-origin')).toBe(extension)
  const response = await handleBrowserCapture(upload(), database, () => store)
  expect(response.status).toBe(200)
  expect(
    (await handleBrowserCapture(upload(), database, () => store)).status,
  ).toBe(401)
  const assets = (await (await handle(req())).json()).assets
  expect(assets.find((x: any) => x.role === 'source-image')).toBeDefined()
  const listed = await listItems(database, 'Captured caption', 0)
  expect(listed.items[0].previewAssetId).toBe(
    assets.find((x: any) => x.role === 'source-image').id,
  )
  const [stored] = await db
    .select()
    .from(schema.archivedAssets)
    .where(eq(schema.archivedAssets.id, listed.items[0].previewAssetId!))
  expect(stored.originalUrl).toBe('https://scontent.cdninstagram.com/full.png')
  const other = JSON.parse(
    (await createBrowserPair(database, { itemId }, 'owner', local)).pairing,
  )
  await db
    .update(schema.browserCapturePairs)
    .set({ expiresAt: new Date(0) })
    .where(
      eq(
        schema.browserCapturePairs.tokenHash,
        createHash('sha256').update(other.token).digest('hex'),
      ),
    )
  expect(
    (
      await handleBrowserCapture(
        new Request(`${local}/api/browser-capture`, {
          method: 'POST',
          headers: {
            origin: extension,
            Authorization: `Bearer ${other.token}`,
          },
          body: form(),
        }),
        database,
        () => store,
      )
    ).status,
  ).toBe(401)
  const wrong = JSON.parse(
      (await createBrowserPair(database, { itemId }, 'owner', local)).pairing,
    ),
    wrongForm = form()
  wrongForm.set(
    'sourceInfo',
    JSON.stringify({
      url: 'https://instagram.com/p/OTHER/',
      caption: '',
      capturedAt: new Date().toISOString(),
      method: 'browser-cdn',
      completeness: 'visible-only',
    }),
  )
  expect(
    (
      await handleBrowserCapture(
        new Request(`${local}/api/browser-capture`, {
          method: 'POST',
          headers: {
            origin: extension,
            Authorization: `Bearer ${wrong.token}`,
          },
          body: wrongForm,
        }),
        database,
        () => store,
      )
    ).status,
  ).toBe(400)
})
it('stores reviewed playback as a recording while preserving title and source caption', async () => {
  const body = new FormData()
  body.append('files', new Blob([jpeg]), 'recording.mp4')
  body.append(
    'sourceInfo',
    JSON.stringify({
      url: 'https://instagram.com/p/MediaTest/',
      caption: '',
      capturedAt: new Date().toISOString(),
      method: 'recorded-playback',
      completeness: 'visible-only',
    }),
  )
  const response = await handle(
    new Request(`${origin}/api/media?item=${itemId}`, {
      method: 'POST',
      headers: { cookie: `library_session=${token}`, origin },
      body,
    }),
  )
  expect(response.status).toBe(200)
  const [item] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, itemId))
  expect(item.title).toBe('Preserve me')
  expect(item.caption).toBe('Captured caption #nails')
  expect(item.contentType).toBe('video')
  expect(item.archiveStatus).toBe('partial')
  // The earlier MP4 fixture deduplicates. A fresh recording retains its explicit provenance role.
  const unique = Buffer.concat([jpeg, Buffer.from('new recording')]),
    fresh = new FormData()
  fresh.append('files', new Blob([unique]), 'reviewed.mp4')
  fresh.append('sourceInfo', body.get('sourceInfo') as string)
  expect(
    (
      await handle(
        new Request(`${origin}/api/media?item=${itemId}`, {
          method: 'POST',
          headers: { cookie: `library_session=${token}`, origin },
          body: fresh,
        }),
      )
    ).status,
  ).toBe(200)
  expect(
    (await (await handle(req())).json()).assets.some(
      (x: any) => x.role === 'recorded-playback',
    ),
  ).toBe(true)
})
it('does not allow unauthenticated pairing or reintroduce a preview-only queue block', async () => {
  const { handleLibrary: library } =
      await import('../src/services/auth/library-http.server'),
    url = 'http://127.0.0.1:3001/api/library'
  const handleLibrary = (
    request: Request,
    get: () => ReturnType<typeof getDb>,
  ) => library(request, get, 'configured-for-session-tests')
  const request = (cookie: string, action: string, input: unknown) =>
    new Request(url, {
      method: 'POST',
      headers: {
        cookie,
        origin: 'http://127.0.0.1:3001',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ action, input }),
    })
  expect(
    (
      await handleLibrary(
        request('', 'browser-pair', { itemId }),
        () => database,
      )
    ).status,
  ).toBe(401)
  expect(
    (
      await handleLibrary(
        request(`library_session=${token}`, 'browser-pair', { itemId }),
        () => database,
      )
    ).status,
  ).toBe(200)
  const old = process.env.PREVIEW_ONLY
  process.env.PREVIEW_ONLY = '1'
  try {
    expect(
      (
        await handleLibrary(
          request(`library_session=${token}`, 'queue-resume', {}),
          () => database,
        )
      ).status,
    ).toBe(200)
  } finally {
    if (old === undefined) delete process.env.PREVIEW_ONLY
    else process.env.PREVIEW_ONLY = old
  }
})

it('disables superseded previews, filters counts/streams and lets the owner restore them', async () => {
  const { supersedePreviews } =
      await import('../src/services/media/asset-visibility.server'),
    { workspaceMutation } =
      await import('../src/services/workspace/workspace.server')
  const [old] = await db
    .insert(schema.archivedAssets)
    .values({
      itemId,
      bucket: 'private',
      objectKey: 'legacy-preview-test',
      role: 'preview',
      mimeType: 'image/jpeg',
      byteSize: 30,
      sha256: 'e'.repeat(64),
      position: 15,
    })
    .returning()
  const [local] = await db
    .insert(schema.archivedAssets)
    .values({
      itemId,
      bucket: 'private',
      objectKey: 'owner-original-test',
      role: 'original',
      mimeType: 'image/jpeg',
      byteSize: 30,
      sha256: 'd'.repeat(64),
      position: 16,
    })
    .returning()
  await supersedePreviews(database, itemId)
  const [disabled] = await db
    .select()
    .from(schema.archivedAssets)
    .where(eq(schema.archivedAssets.id, old.id))
  expect(disabled.disabledAt).not.toBeNull()
  expect(disabled.disabledReason).toBe('superseded-preview')
  const visible = await (await handle(req())).json()
  expect(visible.assets.some((x: any) => x.id === old.id)).toBe(false)
  expect(visible.assets.some((x: any) => x.id === local.id)).toBe(true)
  expect(
    (await handle(req(undefined, undefined, { asset: old.id }))).status,
  ).toBe(404)
  const expanded = await handle(
    new Request(`${origin}/api/media?item=${itemId}&includeDisabled=1`, {
      headers: { cookie: `library_session=${token}` },
    }),
  )
  expect((await expanded.json()).assets.some((x: any) => x.id === old.id)).toBe(
    true,
  )
  const listing = await listItems(database, 'Captured caption', 0)
  expect(listing.items[0].assetCount).toBe(visible.assets.length)
  await workspaceMutation(
    database,
    'asset-edit',
    { id: old.id, disabled: false },
    'owner',
  )
  await supersedePreviews(database, itemId)
  const [restored] = await db
    .select()
    .from(schema.archivedAssets)
    .where(eq(schema.archivedAssets.id, old.id))
  expect(restored.disabledAt).toBeNull()
  expect(restored.disabledReason).toBe('owner-restored')
  expect(
    (await (await handle(req())).json()).assets.some(
      (x: any) => x.id === old.id,
    ),
  ).toBe(true)
})
it('recognizes legacy public originals without disabling local uploads or videos', async () => {
  const { supersedePreviews } =
    await import('../src/services/media/asset-visibility.server')
  await db
    .update(schema.savedItems)
    .set({ sourceMetadata: { publicCapture: { method: 'public-page' } } })
    .where(eq(schema.savedItems.id, itemId))
  const [old] = await db
    .insert(schema.archivedAssets)
    .values({
      itemId,
      bucket: 'private',
      objectKey: 'legacy-cdn-crop',
      originalUrl: 'https://scontent.cdninstagram.com/crop.jpg',
      role: 'original',
      mimeType: 'image/jpeg',
      byteSize: 30,
      sha256: 'c'.repeat(64),
      createdAt: new Date(0),
      position: 17,
    })
    .returning()
  await supersedePreviews(database, itemId)
  expect(
    (
      await db
        .select()
        .from(schema.archivedAssets)
        .where(eq(schema.archivedAssets.id, old.id))
    )[0].disabledReason,
  ).toBe('superseded-preview')
  expect(
    (await (await handle(req())).json()).assets.some((x: any) =>
      x.mimeType.startsWith('video/'),
    ),
  ).toBe(true)
})

it('keeps hidden and archived captures recoverable without changing owner metadata', async () => {
  const { workspaceMutation } =
    await import('../src/services/workspace/workspace.server')
  const [asset] = await db
    .select()
    .from(schema.archivedAssets)
    .where(eq(schema.archivedAssets.itemId, itemId))
  for (const visibility of ['hidden', 'archived', 'active'] as const) {
    await workspaceMutation(
      database,
      'asset-edit',
      { id: asset.id, visibility },
      'owner',
    )
    const [updated] = await db
      .select()
      .from(schema.archivedAssets)
      .where(eq(schema.archivedAssets.id, asset.id))
    expect(updated.objectKey).toBe(asset.objectKey)
    expect(updated.sha256).toBe(asset.sha256)
    expect(updated.altText).toBe(asset.altText)
    expect(updated.disabledAt === null).toBe(visibility === 'active')
    expect(updated.disabledReason).toBe(
      visibility === 'active'
        ? 'owner-restored'
        : visibility === 'archived'
          ? 'owner-archived'
          : 'owner-disabled',
    )
    const visible = await (await handle(req())).json()
    expect(visible.assets.some((x: any) => x.id === asset.id)).toBe(
      visibility === 'active',
    )
  }
})

it('forced CDN refresh rewrites identical original bytes while keeping asset metadata', async () => {
  const [asset] = await db
    .select()
    .from(schema.archivedAssets)
    .where(
      eq(
        schema.archivedAssets.sha256,
        createHash('sha256').update(png).digest('hex'),
      ),
    )
  const before = puts
  const f = new FormData()
  f.append('files', new Blob([png]), 'full.png')
  f.append(
    'sourceInfo',
    JSON.stringify({
      url: 'https://instagram.com/p/MediaTest/',
      caption: '',
      method: 'browser-cdn',
      capturedAt: new Date().toISOString(),
      completeness: 'visible-only',
      forceRefresh: true,
      reachedEnd: true,
      assets: [
        {
          url: 'https://scontent.cdninstagram.com/full.png',
          slide: 0,
          kind: 'image',
        },
      ],
    }),
  )
  const response = await handle(
    new Request(origin + '/api/media?item=' + itemId, {
      method: 'POST',
      headers: { origin, cookie: `library_session=${token}` },
      body: f,
    }),
  )
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({
    saved: 0,
    refreshed: 1,
    duplicate: 1,
    failed: 0,
  })
  expect(puts).toBe(before + 1)
  expect(Buffer.from(objects.get(asset.objectKey)!)).toEqual(png)
  const [updated] = await db
    .select()
    .from(schema.archivedAssets)
    .where(eq(schema.archivedAssets.id, asset.id))
  expect(updated.altText).toBe(asset.altText)
  expect(updated.workflow).toBe(asset.workflow)
  expect(updated.disabledReason).toBe(asset.disabledReason)
})
