import { beforeAll, afterAll, it, expect, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { eq } from 'drizzle-orm'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import {
  mutateCaptureQueue,
  readCaptureQueue,
} from '../src/services/library/capture-queue.server'
import {
  createCollection,
  manageCollection,
} from '../src/services/library/collections.server'
import { captureQueueTick } from '../src/services/media/capture-worker.server'
import {
  CaptureStopped,
  parsePublicPost,
  downloadPublicPost,
} from '../src/services/media/public-instagram.server'
import { listItems } from '../src/services/library/items.server'
import { pageNumbers } from '../src/domain/items/pagination'
const pg = new PGlite({ extensions: { vector } })
const db = drizzle(pg, { schema })
const database = db as unknown as ReturnType<typeof getDb>
let a: string, b: string, itemId: string
const t = new Date('2026-10-09T10:00:00Z')
beforeAll(async () => {
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  a = (await createCollection(database, { name: 'Queue A' })).id
  b = (await createCollection(database, { name: 'Queue B' })).id
  const [item] = await db
    .insert(schema.savedItems)
    .values({
      originalUrl: 'https://www.instagram.com/artist/p/QUEUE/',
      canonicalUrl: 'https://www.instagram.com/artist/p/QUEUE/',
      source: 'instagram',
      title: 'Keep',
      notes: 'My notes',
    })
    .returning()
  itemId = item.id
  await db.insert(schema.itemCollections).values([
    { itemId, collectionId: a },
    { itemId, collectionId: b },
  ])
}, 30000)
afterAll(() => pg.close())
it('snapshots collection posts, deduplicates pending jobs, and validates pauses', async () => {
  const first = await mutateCaptureQueue(
    database,
    'queue-capture',
    { scope: a, cooldownMinutes: 20 },
    t,
  )
  const second = await mutateCaptureQueue(
    database,
    'queue-capture',
    { scope: a, cooldownMinutes: 10 },
    t,
  )
  expect(second).toEqual({ ...first, duplicate: true })
  await mutateCaptureQueue(
    database,
    'queue-capture',
    { scope: b, cooldownMinutes: 30 },
    t,
  )
  await expect(
    mutateCaptureQueue(
      database,
      'queue-capture',
      { scope: 'all', cooldownMinutes: 1 },
      t,
    ),
  ).rejects.toThrow()
  expect((await readCaptureQueue(database)).jobs.length).toBe(2)
})
it('serializes collections and persists a pause from actual completion', async () => {
  await mutateCaptureQueue(database, 'queue-next', {}, t)
  const q = await readCaptureQueue(database)
  expect(q.current?.itemId).toBe(itemId)
  await expect(
    mutateCaptureQueue(
      database,
      'queue-finish-post',
      { jobId: q.current!.jobId, itemId, outcome: 'captured' },
      t,
    ),
  ).rejects.toThrow('Attach media')
  await mutateCaptureQueue(
    database,
    'queue-finish-post',
    { jobId: q.current!.jobId, itemId, outcome: 'skipped' },
    t,
  )
  const waiting = await readCaptureQueue(database)
  expect(new Date(waiting.control.nextCollectionAt!).getTime()).toBe(
    t.getTime() + 20 * 60000,
  )
  await expect(
    mutateCaptureQueue(
      database,
      'queue-next',
      {},
      new Date(t.getTime() + 19 * 60000),
    ),
  ).rejects.toThrow('collection pause')
  await mutateCaptureQueue(
    database,
    'queue-next',
    {},
    new Date(t.getTime() + 20 * 60000),
  )
  expect((await readCaptureQueue(database)).current?.jobId).not.toBe(
    q.current!.jobId,
  )
})
it('stops without source calls when paused and requires explicit resume', async () => {
  const source = vi.fn()
  const store = { bucket: 'test', put: vi.fn(), remove: vi.fn(), get: vi.fn() }
  await mutateCaptureQueue(database, 'queue-block', {
    reason: 'Challenge or account warning',
  })
  expect(await captureQueueTick(database, store, source)).toBe('idle')
  expect(source).not.toHaveBeenCalled()
  await mutateCaptureQueue(database, 'queue-resume', {})
  const q = await readCaptureQueue(database)
  expect(q.control.paused).toBe(0)
})
it('archives one post under one item and preserves owner metadata', async () => {
  const store = { bucket: 'test', put: vi.fn(), remove: vi.fn(), get: vi.fn() }
  const source = vi.fn(async () => ({
    sourceId: 'QUEUE',
    title: 'Public caption',
    contentType: 'image',
    metadata: {
      displayName: undefined,
      publishedDateText: undefined,
      openGraphTitle: '',
      openGraphDescription: '',
      sourceUrl: 'https://www.instagram.com/artist/p/QUEUE/',
      imageSelection: 'rendered-cdn',
      mediaClassification: 'unknown',
      carouselNeedsBrowser: false,
    },
    stopReason: undefined,
    caption: 'Public caption #nails',
    creator: 'artist',
    urls: [],
    files: [
      {
        bytes: Buffer.from('test-media'),
        mime: 'image/jpeg',
        originalUrl: 'https://scontent.cdninstagram.com/image.jpg',
      },
    ],
  }))
  expect(await captureQueueTick(database, store, source)).toBe('captured')
  expect(store.put).toHaveBeenCalledTimes(1)
  const [item] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, itemId))
  expect(item.title).toBe('Keep')
  expect(item.notes).toBe('My notes')
  expect(item.archiveStatus).toBe('partial')
  const assets = await db.select().from(schema.archivedAssets)
  expect(assets.length).toBe(1)
  expect(assets[0].itemId).toBe(itemId)
})
it('rename, pin, move and group deletion preserve saved items and assets', async () => {
  await manageCollection(database, 'manage-collection', {
    kind: 'rename',
    id: a,
    name: 'Renamed',
  })
  await manageCollection(database, 'manage-collection', {
    kind: 'pin',
    id: a,
    pinned: true,
  })
  let listing = await listItems(database, '', 0)
  expect(listing.collections[0].id).toBe(a)
  await expect(
    manageCollection(database, 'manage-collection', {
      kind: 'rename',
      id: b,
      name: 'renamed',
    }),
  ).rejects.toThrow('already exists')
  await manageCollection(database, 'manage-collection', {
    kind: 'move',
    id: a,
    destinationId: b,
  })
  expect((await db.select().from(schema.itemCollections)).length).toBe(1)
  await mutateCaptureQueue(database, 'queue-capture', {
    scope: b,
    cooldownMinutes: 20,
  })
  await manageCollection(database, 'manage-collection', {
    kind: 'delete',
    id: b,
  })
  expect((await db.select().from(schema.savedItems)).length).toBe(1)
  expect((await db.select().from(schema.archivedAssets)).length).toBe(1)
  expect((await db.select().from(schema.itemCollections)).length).toBe(0)
  expect(
    (await readCaptureQueue(database)).jobs
      .filter((j) => j.scope === b)
      .every((j) => j.status !== 'queued'),
  ).toBe(true)
  listing = await listItems(database, '', 0, 'unfiled', 'nails')
  expect(listing.total).toBe(1)
  expect(listing.totalPages).toBe(1)
})
it('uses ellipses while always exposing first, last and adjacent pages', () => {
  expect(pageNumbers(1, 3)).toEqual([1, 2, 3])
  expect(pageNumbers(1, 20)).toEqual([1, 2, 3, 4, 'ellipsis', 20])
  expect(pageNumbers(10, 20)).toEqual([
    1,
    'ellipsis',
    9,
    10,
    11,
    'ellipsis',
    20,
  ])
  expect(pageNumbers(20, 20)).toEqual([1, 'ellipsis', 17, 18, 19, 20])
})
const html =
  '<meta property="og:url" content="https://www.instagram.com/p/QUEUE/"><meta property="og:description" content="Caption"><meta property="og:image" content="https://scontent.cdninstagram.com/photo.jpg">'
it('validates post identity, source hosts and access restrictions before downloading', async () => {
  expect(
    parsePublicPost(html, 'https://www.instagram.com/artist/p/QUEUE/').sourceId,
  ).toBe('QUEUE')
  expect(() =>
    parsePublicPost(html, 'https://www.instagram.com/p/OTHER/'),
  ).toThrow()
  expect(() =>
    parsePublicPost(
      html.replace(
        'https://scontent.cdninstagram.com/photo.jpg',
        'http://127.0.0.1/internal',
      ),
      'https://www.instagram.com/p/QUEUE/',
    ),
  ).toThrow('unsupported')
  expect(() =>
    parsePublicPost(
      html + '<form action="/accounts/login/"></form>',
      'https://www.instagram.com/p/QUEUE/',
    ),
  ).toThrow('login')
  const fetcher = vi.fn<typeof fetch>(
    async () => new Response('limited', { status: 429 }),
  )
  await expect(
    downloadPublicPost('https://www.instagram.com/p/QUEUE/', fetcher),
  ).rejects.toBeInstanceOf(CaptureStopped)
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(fetcher.mock.calls[0]).toHaveLength(2)
})
it('does not follow login redirects or send credentials', async () => {
  const fetcher = vi.fn<typeof fetch>(
    async () =>
      new Response(null, {
        status: 302,
        headers: { location: '/accounts/login/' },
      }),
  )
  await expect(
    downloadPublicPost('https://www.instagram.com/p/QUEUE/', fetcher),
  ).rejects.toThrow('redirect')
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(fetcher.mock.calls[0][1]).toMatchObject({
    credentials: 'omit',
    redirect: 'manual',
  })
})

it('retains successful files after storage failure and blocks later source calls', async () => {
  const [item] = await db
    .insert(schema.savedItems)
    .values({
      originalUrl: 'https://www.instagram.com/p/PARTIAL/',
      canonicalUrl: 'https://www.instagram.com/p/PARTIAL/',
      source: 'instagram',
    })
    .returning()
  await db
    .update(schema.captureQueue)
    .set({ paused: 0, nextPostAt: null, nextCollectionAt: null })
  const collection = await createCollection(database, {
    name: 'Partial capture',
  })
  await db
    .insert(schema.itemCollections)
    .values({ itemId: item.id, collectionId: collection.id })
  await mutateCaptureQueue(database, 'queue-capture', {
    scope: collection.id,
    cooldownMinutes: 20,
  })
  const source = vi.fn(async () => ({
    sourceId: 'PARTIAL',
    title: undefined,
    contentType: 'image',
    metadata: {
      displayName: undefined,
      publishedDateText: undefined,
      openGraphTitle: '',
      openGraphDescription: '',
      sourceUrl: 'https://www.instagram.com/p/PARTIAL/',
      imageSelection: 'open-graph-preview',
      mediaClassification: 'unknown',
      carouselNeedsBrowser: false,
    },
    caption: '',
    creator: undefined,
    urls: [],
    stopReason: undefined,
    files: [1, 2].map((n) => ({
      bytes: Buffer.from(`partial-${n}`),
      mime: 'image/jpeg',
      originalUrl: `https://scontent.cdninstagram.com/${n}.jpg`,
    })),
  }))
  const store = {
    bucket: 'test',
    put: vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('storage')),
    get: vi.fn(),
    remove: vi.fn(),
  }
  expect(await captureQueueTick(database, store, source)).toBe('blocked')
  expect(
    (
      await db
        .select()
        .from(schema.archivedAssets)
        .where(eq(schema.archivedAssets.itemId, item.id))
    ).length,
  ).toBe(1)
  expect((await readCaptureQueue(database)).control.paused).toBe(1)
  expect(await captureQueueTick(database, store, source)).toBe('idle')
  expect(source).toHaveBeenCalledTimes(1)
})

it('maps verified public Reel fields and keeps source wrappers as provenance', () => {
  const page =
    html
      .replace(
        'https://www.instagram.com/p/QUEUE/',
        'https://www.instagram.com/artist/reel/QUEUE/',
      )
      .replace(
        'content="Caption"',
        'content="12 likes, 2 comments - artist on October 6, 2026: &quot;A nail look #nails&quot;. "',
      ) +
    '<meta property="og:title" content="Artist Name on Instagram: &quot;A nail look #nails&quot;">'
  const post = parsePublicPost(page, 'https://www.instagram.com/reel/QUEUE/')
  expect(post.creator).toBe('artist')
  expect(post.caption).toBe('A nail look #nails')
  expect(post.title).toBe('A nail look #nails')
  expect(post.contentType).toBe('video')
  expect(post.metadata.displayName).toBe('Artist Name')
  expect(post.metadata.publishedDateText).toBe('October 6, 2026')
})

it('prefers the largest body CDN image over a decorated Open Graph preview', () => {
  const post = parsePublicPost(
    html +
      '<article><img alt="artist profile picture" src="https://scontent.cdninstagram.com/profile.jpg"><img src="https://scontent.cdninstagram.com/small.jpg" srcset="https://scontent.cdninstagram.com/medium.jpg 640w, https://scontent.cdninstagram.com/full.jpg 1440w"><div class=" _9zm2"></div></article>',
    'https://www.instagram.com/p/QUEUE/',
  )
  expect(post.urls).toEqual(['https://scontent.cdninstagram.com/full.jpg'])
  expect(post.metadata.imageSelection).toBe('rendered-cdn')
  expect(post.metadata.carouselNeedsBrowser).toBe(true)
})
it('queues a single saved post for live testing without capturing its collection', async () => {
  const x = (await mutateCaptureQueue(database, 'queue-capture', {
    scope: `item:${itemId}`,
    cooldownMinutes: 20,
  })) as { id: string }
  const members = await db
    .select()
    .from(schema.captureJobItems)
    .where(eq(schema.captureJobItems.jobId, x.id))
  expect(members.map((x) => x.itemId)).toEqual([itemId])
})

it('persists a custom pause without resetting appearance and snapshots it for new jobs', async () => {
  const { workspaceMutation } =
    await import('../src/services/workspace/workspace.server')
  const { queueInput } =
    await import('../src/services/library/capture-queue.server')
  await workspaceMutation(
    database,
    'settings-save',
    { preferences: { palette: 'sand', mode: 'dark' } },
    'owner',
  )
  const oldJobs = (await readCaptureQueue(database)).jobs.map((x) => [
    x.id,
    x.cooldownMinutes,
  ])
  await workspaceMutation(
    database,
    'settings-save',
    { capturePauseMinutes: 57 },
    'owner',
  )
  const [settings] = await db.select().from(schema.appSettings)
  expect(settings.preferences).toMatchObject({
    palette: 'sand',
    mode: 'dark',
    capturePauseMinutes: 57,
  })
  expect((await readCaptureQueue(database)).cooldownMinutes).toBe(57)
  expect(
    (await readCaptureQueue(database)).jobs.map((x) => [
      x.id,
      x.cooldownMinutes,
    ]),
  ).toEqual(oldJobs)
  const collection = await createCollection(database, {
    name: 'Custom pause test',
  })
  await db
    .insert(schema.itemCollections)
    .values({ itemId, collectionId: collection.id })
  const job = await mutateCaptureQueue(
    database,
    'queue-capture',
    { scope: collection.id },
    t,
  )
  const [saved] = await db
    .select()
    .from(schema.captureJobs)
    .where(eq(schema.captureJobs.id, (job as { id: string }).id))
  expect(saved.cooldownMinutes).toBe(57)
  await workspaceMutation(
    database,
    'settings-save',
    { capturePauseMinutes: 120 },
    'owner',
  )
  expect(
    (await readCaptureQueue(database)).jobs.find((x) => x.id === saved.id)
      ?.cooldownMinutes,
  ).toBe(57)
  for (const value of [9, 1441, 10.5]) {
    expect(
      queueInput.safeParse({ scope: 'all', cooldownMinutes: value }).success,
    ).toBe(false)
    await expect(
      workspaceMutation(
        database,
        'settings-save',
        { capturePauseMinutes: value },
        'owner',
      ),
    ).rejects.toThrow()
  }
  expect(
    queueInput.safeParse({ scope: 'all', cooldownMinutes: 1440 }).success,
  ).toBe(true)
})

it('refreshes only selected posts, including complete posts, without resetting metadata', async () => {
  const ids = [] as string[]
  for (let index = 0; index < 3; index++) {
    const [item] = await db
      .insert(schema.savedItems)
      .values({
        originalUrl: `https://www.instagram.com/p/REFRESH${index}/`,
        canonicalUrl: `https://www.instagram.com/p/REFRESH${index}/`,
        source: 'instagram',
        archiveStatus: 'archived',
        title: `Owner title ${index}`,
        notes: 'Keep notes',
      })
      .returning()
    ids.push(item.id)
  }
  const first = (await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: [ids[1], ids[0], ids[0]], refresh: true },
    t,
  )) as { id: string; total: number }
  expect(first.total).toBe(2)
  const queued = await db
    .select()
    .from(schema.captureJobItems)
    .where(eq(schema.captureJobItems.jobId, first.id))
  expect(queued.map((x) => x.itemId).sort()).toEqual(ids.slice(0, 2).sort())
  const repeated = await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: ids.slice(0, 2).reverse(), refresh: true },
    t,
  )
  expect(repeated).toMatchObject({ id: first.id, duplicate: true })
  expect(
    (
      await db
        .select()
        .from(schema.savedItems)
        .where(eq(schema.savedItems.id, ids[0]))
    )[0],
  ).toMatchObject({
    title: 'Owner title 0',
    notes: 'Keep notes',
    archiveStatus: 'archived',
  })
  const single = (await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: [ids[2]], refresh: true },
    t,
  )) as { id: string }
  expect(
    (
      await db
        .select()
        .from(schema.captureJobs)
        .where(eq(schema.captureJobs.id, single.id))
    )[0].scope,
  ).toBe(`item:${ids[2]}`)
  await expect(
    mutateCaptureQueue(
      database,
      'queue-capture',
      { ids: [ids[0]], scope: 'all', refresh: true },
      t,
    ),
  ).rejects.toThrow()
})

it('forces queued static refresh to rewrite existing CDN bytes without an extension', async () => {
  const { createHash } = await import('node:crypto')
  await db.delete(schema.captureJobs)
  await db.update(schema.captureQueue).set({
    paused: 0,
    stopReason: null,
    nextPostAt: null,
    nextCollectionAt: null,
  })
  const [item] = await db
    .insert(schema.savedItems)
    .values({
      source: 'instagram',
      originalUrl: 'https://www.instagram.com/artist/reel/STATICREFRESH/',
      canonicalUrl: 'https://www.instagram.com/artist/reel/STATICREFRESH/',
      title: 'Owner title',
      notes: 'Owner notes',
      archiveStatus: 'archived',
    })
    .returning()
  const bytes = Buffer.from('unchanged-static-cover')
  const [asset] = await db
    .insert(schema.archivedAssets)
    .values({
      itemId: item.id,
      bucket: 'test',
      objectKey: 'existing-full-cover',
      role: 'source-image',
      mimeType: 'image/jpeg',
      byteSize: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      altText: 'Keep alt text',
      workflow: 'used',
    })
    .returning()
  await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: [item.id], refresh: true },
    new Date(),
  )
  expect((await readCaptureQueue(database)).jobs[0].forceRefresh).toBe(true)
  const store = { bucket: 'test', put: vi.fn(), remove: vi.fn(), get: vi.fn() }
  const download = vi.fn(async () => ({
    sourceId: 'STATICREFRESH',
    title: 'Source title',
    contentType: 'video',
    caption: 'Source caption',
    creator: 'artist',
    metadata: {
      displayName: undefined,
      publishedDateText: undefined,
      openGraphTitle: '',
      openGraphDescription: '',
      sourceUrl: item.canonicalUrl,
      imageSelection: 'rendered-cdn',
      mediaClassification: 'unknown',
      carouselNeedsBrowser: false,
    },
    urls: [],
    stopReason: undefined,
    files: [
      {
        bytes,
        mime: 'image/jpeg',
        originalUrl: 'https://scontent.cdninstagram.com/full-cover.jpg',
      },
    ],
  }))
  expect(await captureQueueTick(database, store, download)).toBe('skipped')
  expect(store.put).toHaveBeenCalledTimes(1)
  expect(store.put.mock.calls[0].slice(0, 3)).toEqual([
    asset.objectKey,
    bytes,
    'image/jpeg',
  ])
  const [updated] = await db
    .select()
    .from(schema.archivedAssets)
    .where(eq(schema.archivedAssets.id, asset.id))
  expect(updated).toMatchObject({
    id: asset.id,
    altText: 'Keep alt text',
    workflow: 'used',
  })
  const [updatedItem] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, item.id))
  expect(updatedItem).toMatchObject({
    title: 'Owner title',
    notes: 'Owner notes',
    contentType: 'video',
  })
})

it('persists the configured object deadline once after completion', async () => {
  const { workspaceMutation } =
    await import('../src/services/workspace/workspace.server')
  await db.delete(schema.captureJobs)
  await db.update(schema.captureQueue).set({
    paused: 0,
    stopReason: null,
    nextPostAt: null,
    nextCollectionAt: null,
  })
  const items = await db
    .insert(schema.savedItems)
    .values(
      [0, 1].map((index) => ({
        source: 'instagram',
        originalUrl: `https://www.instagram.com/p/PACING${index}/`,
        canonicalUrl: `https://www.instagram.com/p/PACING${index}/`,
      })),
    )
    .returning()
  await workspaceMutation(
    database,
    'settings-save',
    { preferences: { postDelay: { mode: 'fixed', seconds: 30 } } },
    'owner',
  )
  const job = (await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: items.map((x) => x.id) },
    t,
  )) as { id: string }
  const first = (await mutateCaptureQueue(database, 'queue-next', {}, t)) as {
    itemId: string
  }
  await mutateCaptureQueue(
    database,
    'queue-finish-post',
    { jobId: job.id, itemId: first.itemId, outcome: 'skipped' },
    t,
  )
  expect(
    new Date((await readCaptureQueue(database)).control.nextPostAt!).getTime(),
  ).toBe(t.getTime() + 30000)
  await workspaceMutation(
    database,
    'settings-save',
    {
      preferences: {
        postDelay: { mode: 'random', minSeconds: 10, maxSeconds: 60 },
      },
    },
    'owner',
  )
  const later = new Date(t.getTime() + 30000)
  const second = (await mutateCaptureQueue(
    database,
    'queue-next',
    {},
    later,
  )) as { itemId: string }
  await mutateCaptureQueue(
    database,
    'queue-finish-post',
    { jobId: job.id, itemId: second.itemId, outcome: 'skipped' },
    later,
  )
  const deadline = (await readCaptureQueue(database)).control.nextPostAt!
  const delta = new Date(deadline).getTime() - later.getTime()
  expect(delta).toBeGreaterThanOrEqual(10000)
  expect(delta).toBeLessThanOrEqual(60000)
  expect((await readCaptureQueue(database)).control.nextPostAt).toEqual(
    deadline,
  )
})

it('disables deliberate object and collection pauses only for the requested job', async () => {
  await db.delete(schema.captureJobs)
  await db.update(schema.captureQueue).set({
    paused: 0,
    stopReason: null,
    nextPostAt: null,
    nextCollectionAt: null,
  })
  const items = await db
    .insert(schema.savedItems)
    .values(
      [0, 1].map((i) => ({
        source: 'instagram',
        originalUrl: `https://www.instagram.com/p/NOPACING${i}/`,
        canonicalUrl: `https://www.instagram.com/p/NOPACING${i}/`,
      })),
    )
    .returning()
  const job = (await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: items.map((x) => x.id), pacingEnabled: false },
    t,
  )) as { id: string }
  expect((await readCaptureQueue(database)).jobs[0].pacingEnabled).toBe(false)
  for (let n = 0; n < 2; n++) {
    const current = (await mutateCaptureQueue(
      database,
      'queue-next',
      {},
      t,
    )) as { itemId: string }
    await mutateCaptureQueue(
      database,
      'queue-finish-post',
      { jobId: job.id, itemId: current.itemId, outcome: 'skipped' },
      t,
    )
    expect(
      new Date(
        (await readCaptureQueue(database)).control.nextPostAt!,
      ).getTime(),
    ).toBe(t.getTime())
  }
  expect(
    new Date(
      (await readCaptureQueue(database)).control.nextCollectionAt!,
    ).getTime(),
  ).toBe(t.getTime())
  const next = (await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: items.map((x) => x.id) },
    t,
  )) as { id: string }
  expect(
    (await readCaptureQueue(database)).jobs.find((x) => x.id === next.id)
      ?.pacingEnabled,
  ).toBe(true)
})

it('retains completed capture history separately while a new capture is queued', async () => {
  const result = await readCaptureQueue(database)
  const completed = result.history.find((job) => job.status === 'completed')
  expect(completed).toBeDefined()
  expect(result.jobs.some((job) => job.status === 'queued')).toBe(true)
  expect(
    result.history.every((job) =>
      ['completed', 'cancelled'].includes(job.status),
    ),
  ).toBe(true)
  expect(
    result.history.some(
      (job) =>
        result.jobs.find((current) => current.id === job.id)?.status ===
        'queued',
    ),
  ).toBe(false)
  expect(
    (await readCaptureQueue(database)).history.find(
      (job) => job.id === completed!.id,
    ),
  ).toEqual(completed)
})

it('repairs legacy Instagram classification and canonical identity without losing owner data or colliding records', async () => {
  const { readFile } = await import('node:fs/promises')
  const savedAt = new Date('2026-01-01')
  const [legacy] = await db
    .insert(schema.savedItems)
    .values({
      source: 'web',
      originalUrl: 'https://www.instagram.com/artist/p/REPAIRONE/',
      canonicalUrl: 'https://www.instagram.com/artist/p/REPAIRONE/',
      title: 'Keep title',
      notes: 'Keep notes',
      savedAt,
      metadataOverrides: { caption: 'My caption' },
    })
    .returning()
  const [bare] = await db
    .insert(schema.savedItems)
    .values({
      source: 'instagram',
      originalUrl: 'https://www.instagram.com/p/REPAIRDUP/',
      canonicalUrl: 'https://www.instagram.com/p/REPAIRDUP/',
    })
    .returning()
  const [collision] = await db
    .insert(schema.savedItems)
    .values({
      source: 'web',
      originalUrl: 'https://www.instagram.com/artist/p/REPAIRDUP/',
      canonicalUrl: 'https://www.instagram.com/artist/p/REPAIRDUP/',
      notes: 'Keep duplicate record',
    })
    .returning()
  const [job] = await db
    .insert(schema.captureJobs)
    .values({
      scope: 'repair-label-fixture',
      name: 'Refresh 106 selected posts',
      status: 'completed',
    })
    .returning()
  await db.insert(schema.captureJobItems).values({
    jobId: job.id,
    itemId: legacy.id,
    position: 0,
    status: 'captured',
  })
  await pg.exec(
    await readFile(
      'src/db/migrations/0020_instagram-post-url-repair.sql',
      'utf8',
    ),
  )
  const [repaired] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, legacy.id))
  expect(repaired).toMatchObject({
    source: 'instagram',
    sourceId: 'REPAIRONE',
    canonicalUrl: 'https://www.instagram.com/p/REPAIRONE/',
    originalUrl: legacy.originalUrl,
    title: 'Keep title',
    notes: 'Keep notes',
    metadataOverrides: { caption: 'My caption' },
    savedAt,
  })
  const [retained] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, collision.id))
  expect(retained).toMatchObject({
    source: 'instagram',
    sourceId: 'REPAIRDUP',
    canonicalUrl: collision.canonicalUrl,
    notes: 'Keep duplicate record',
  })
  expect(
    (
      await db
        .select()
        .from(schema.savedItems)
        .where(eq(schema.savedItems.id, bare.id))
    ).length,
  ).toBe(1)
  expect(
    (
      await db
        .select()
        .from(schema.captureJobs)
        .where(eq(schema.captureJobs.id, job.id))
    )[0].name,
  ).toBe('Refresh 1 posts (106 selected)')
  expect(
    (await listItems(database, 'artist/p/REPAIRONE', 0)).items.some(
      (x) => x.id === legacy.id,
    ),
  ).toBe(true)
})

it('snapshots explicit selection order and preserves a pending job when the same selection is reordered', async () => {
  const rows = await db
    .insert(schema.savedItems)
    .values(
      ['Zebra selection', 'Alpha selection', 'Middle selection'].map(
        (title, i) => ({
          title,
          source: 'instagram',
          originalUrl: `https://www.instagram.com/p/ORDER${i}/`,
          canonicalUrl: `https://www.instagram.com/p/ORDER${i}/`,
        }),
      ),
    )
    .returning()
  const ids = [rows[2].id, rows[0].id, rows[1].id]
  const job = await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids, refresh: true },
    t,
  )
  const positions = await db
    .select()
    .from(schema.captureJobItems)
    .where(eq(schema.captureJobItems.jobId, job!.id as string))
    .orderBy(schema.captureJobItems.position)
  expect(positions.map((x) => x.itemId)).toEqual(ids)
  const duplicate = await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: [...ids].reverse(), refresh: true },
    t,
  )
  expect(duplicate!.id).toBe(job!.id)
  expect(duplicate!.duplicate).toBe(true)
  expect(
    (
      await db
        .select()
        .from(schema.captureJobItems)
        .where(eq(schema.captureJobItems.jobId, job!.id as string))
        .orderBy(schema.captureJobItems.position)
    ).map((x) => x.itemId),
  ).toEqual(ids)
  const exact = await listItems(
    database,
    '',
    0,
    'all',
    '',
    'all',
    false,
    'exact',
    'saved-desc',
    ids,
  )
  expect(new Set(exact.items.map((x) => x.id))).toEqual(new Set(ids))
  expect(exact.items).toHaveLength(3)
  await mutateCaptureQueue(database, 'queue-cancel', { id: job!.id }, t)
})

it('uses the same pinned and alphabetical order for Select all and collection capture', async () => {
  const folder = await createCollection(database, {
    name: 'Ordered collection',
  })
  const rows = await db
    .insert(schema.savedItems)
    .values(
      ['Zebra sort', 'Alpha sort', 'Middle sort'].map((title, i) => ({
        title,
        source: 'instagram',
        originalUrl: `https://www.instagram.com/p/SORT${i}/`,
        canonicalUrl: `https://www.instagram.com/p/SORT${i}/`,
        pinned: i === 0,
      })),
    )
    .returning()
  await db
    .insert(schema.itemCollections)
    .values(rows.map((x) => ({ itemId: x.id, collectionId: folder.id })))
  const list = await listItems(
    database,
    '',
    0,
    folder.id,
    '',
    'all',
    true,
    'exact',
    'title-asc',
  )
  expect(list.selectionIds).toEqual([rows[0].id, rows[1].id, rows[2].id])
  const job = await mutateCaptureQueue(
    database,
    'queue-capture',
    { scope: folder.id, sort: 'title-asc', refresh: true },
    t,
  )
  const positions = await db
    .select()
    .from(schema.captureJobItems)
    .where(eq(schema.captureJobItems.jobId, job!.id as string))
    .orderBy(schema.captureJobItems.position)
  expect(positions.map((x) => x.itemId)).toEqual(list.selectionIds)
  await db
    .update(schema.savedItems)
    .set({ title: 'ZZZ after selection' })
    .where(eq(schema.savedItems.id, rows[1].id))
  expect(
    (
      await db
        .select()
        .from(schema.captureJobItems)
        .where(eq(schema.captureJobItems.jobId, job!.id as string))
        .orderBy(schema.captureJobItems.position)
    ).map((x) => x.itemId),
  ).toEqual(list.selectionIds)
  await mutateCaptureQueue(database, 'queue-cancel', { id: job!.id }, t)
})

it('rejects cropped public CDN variants and selects an exposed uncropped alternative without changing its signature', () => {
  const crop =
    'https://scontent.cdninstagram.com/photo.jpg?stp=c0.150.640.640a_dst-jpg&oh=crop'
  const full =
    'https://scontent.cdninstagram.com/photo.jpg?stp=dst-jpg_e35&oh=signed-original'
  const page = `${html}<article><img src="${crop}" srcset="${crop} 1440w, ${full} 1080w"></article>`
  expect(
    parsePublicPost(page, 'https://www.instagram.com/p/QUEUE/').urls,
  ).toEqual([full])
  const croppedOnly = html.replace(
    /content="https:\/\/scontent.cdninstagram.com\/[^"]+"/,
    `content="${crop}"`,
  )
  expect(() =>
    parsePublicPost(croppedOnly, 'https://www.instagram.com/p/QUEUE/'),
  ).toThrow('No uncropped')
})

it('downloads uncropped CDN bytes unchanged with no-store and never fetches a cropped-only preview', async () => {
  const bytes = Buffer.from('ffd8ff000102030405060708090a0b', 'hex')
  const full =
    'https://scontent.cdninstagram.com/uncropped.jpg?oh=original-signature'
  const page = `${html}<article><img src="${full}"></article>`
  let fetchCount = 0
  const fetcher = vi.fn<typeof fetch>(async () =>
    ++fetchCount === 1
      ? new Response(page, { headers: { 'content-type': 'text/html' } })
      : new Response(bytes, { headers: { 'content-type': 'image/jpeg' } }),
  )
  const post = await downloadPublicPost(
    'https://www.instagram.com/p/QUEUE/',
    fetcher,
  )
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(fetcher.mock.calls[1][0]).toBe(full)
  expect(
    fetcher.mock.calls.every(([, options]) => options?.cache === 'no-store'),
  ).toBe(true)
  expect(post.files[0].bytes).toEqual(bytes)
  const croppedPage = html.replace(
    'https://scontent.cdninstagram.com/photo.jpg',
    'https://scontent.cdninstagram.com/photo.jpg?stp=c0.150.640.640a_dst-jpg',
  )
  const croppedFetch = vi.fn<typeof fetch>(
    async () =>
      new Response(croppedPage, { headers: { 'content-type': 'text/html' } }),
  )
  await expect(
    downloadPublicPost('https://www.instagram.com/p/QUEUE/', croppedFetch),
  ).rejects.toThrow('No uncropped')
  expect(croppedFetch).toHaveBeenCalledTimes(1)
})
