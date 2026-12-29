import { it, expect, beforeAll, afterAll, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import { captureQueueTick } from '../src/services/media/capture-worker.server'
import { mutateCaptureQueue } from '../src/services/library/capture-queue.server'
import { renderedPostSnapshot } from '../src/services/media/rendered-instagram.server'
import { PublishedVideoUnavailable } from '../src/services/media/video-download.server'
import { determineRetrieval } from '../src/domain/media/retrieval'
import { captureCompleteness } from '../src/domain/media/capture-completeness'
const pg = new PGlite({ extensions: { vector } }),
  db = drizzle(pg, { schema }),
  database = db as unknown as ReturnType<typeof getDb>
beforeAll(() => migrate(db, { migrationsFolder: './src/db/migrations' }), 30000)
afterAll(() => pg.close())
it('persists video-only retrieval and recording recovery without inventing an image download or retaining image-only classification', async () => {
  const url = 'https://www.instagram.com/reel/VIDEOPLAN/'
  const [item] = await db
    .insert(schema.savedItems)
    .values({
      source: 'instagram',
      originalUrl: url,
      canonicalUrl: url,
      contentType: 'image',
      sourceMetadata: { mediaClassification: 'image-only' },
    })
    .returning()
  await mutateCaptureQueue(database, 'queue-capture', {
    ids: [item.id],
    refresh: true,
  })
  const post = renderedPostSnapshot(
    `<meta property="og:url" content="${url}"><main><video></video></main>`,
    url,
    undefined,
    true,
  )
  const retrieval = determineRetrieval({
    videoSlides: [0],
    imageSlides: [],
    visitedSlides: 1,
    expectedSlides: 1,
    knownVideo: true,
    reel: true,
    reachedEnd: true,
  })
  const store = { bucket: 'test', put: vi.fn(), get: vi.fn(), remove: vi.fn() }
  expect(
    await captureQueueTick(database, store, async () => ({
      ...post,
      contentType: 'video',
      metadata: {
        ...post.metadata,
        mediaClassification: 'video-only',
        retrieval,
      },
      files: [],
      stopReason: undefined,
    })),
  ).toBe('skipped')
  const [saved] = await db.select().from(schema.savedItems)
  expect(saved).toMatchObject({
    contentType: 'video',
    sourceMetadata: {
      mediaClassification: 'video-only',
      retrieval: { objectType: 'video', videoMethod: 'recording' },
    },
  })
  expect(
    (await db.select().from(schema.captureJobItems))[0].issue,
  ).toMatchObject({ category: 'video-needed', recovery: 'video' })
  expect(captureCompleteness(saved, [], new Set())).toEqual([
    'video-recording-needed',
  ])
  expect(store.put).not.toHaveBeenCalled()
})

it('falls back from an unavailable published file to video-only playback recording', async () => {
  const url = 'https://www.instagram.com/reel/PLAYBACK/'
  const [item] = await db
    .insert(schema.savedItems)
    .values({ source: 'instagram', originalUrl: url, canonicalUrl: url })
    .returning()
  const later = new Date(Date.now() + 86400000)
  await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: [item.id], videoOnly: true },
    later,
  )
  const post = renderedPostSnapshot(
    `<meta property="og:url" content="${url}"><main><video></video></main>`,
    url,
    undefined,
    true,
  )
  const store = { bucket: 'test', put: vi.fn(), get: vi.fn(), remove: vi.fn() }
  const download = vi.fn(async () => {
    throw new PublishedVideoUnavailable()
  })
  const video = Buffer.from('recorded fixture')
  expect(
    await captureQueueTick(
      database,
      store,
      async () => ({
        ...post,
        stopReason: undefined,
        files: [
          {
            mime: 'image/jpeg',
            bytes: Buffer.from('cover fixture'),
            originalUrl: url,
          },
          {
            mime: 'video/webm',
            bytes: video,
            originalUrl: url,
            role: 'recorded-playback',
          },
        ],
      }),
      later,
      download,
    ),
  ).toBe('captured')
  expect(download).toHaveBeenCalledOnce()
  expect(store.put).toHaveBeenCalledOnce()
  expect(await db.select().from(schema.archivedAssets)).toEqual([
    expect.objectContaining({ itemId: item.id, role: 'recorded-playback' }),
  ])
})

it('pauses a video job at an age gate and retains the object for access review', async () => {
  const url = 'https://www.instagram.com/reel/AGEGATE/'
  const [item] = await db
    .insert(schema.savedItems)
    .values({ source: 'instagram', originalUrl: url, canonicalUrl: url })
    .returning()
  const later = new Date(Date.now() + 2 * 86400000)
  await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: [item.id], videoOnly: true },
    later,
  )
  const store = { bucket: 'test', put: vi.fn(), get: vi.fn(), remove: vi.fn() }
  expect(
    await captureQueueTick(
      database,
      store,
      async () => {
        renderedPostSnapshot(
          `<meta property="og:url" content="${url}"><main>This content is age-restricted based on your age or account settings. Log in to continue.</main>`,
          url,
        )
        throw Error('Age gate was not detected')
      },
      later,
      async () => {
        throw new PublishedVideoUnavailable()
      },
    ),
  ).toBe('blocked')
  const [control] = await db.select().from(schema.captureQueue)
  expect(control).toMatchObject({ paused: 1, stopCategory: 'restriction' })
  const rows = await db.select().from(schema.captureJobItems)
  expect(rows.find((row) => row.itemId === item.id)).toMatchObject({
    status: 'awaiting_capture',
    issue: {
      category: 'restriction',
      recovery: 'review',
      reason: expect.stringContaining('eligible signed-in account'),
    },
  })
  expect(store.put).not.toHaveBeenCalled()
})
