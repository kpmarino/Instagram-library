import { it, expect, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import type { MediaStore } from '../src/services/media/storage.server'
import {
  mutateCaptureQueue,
  readCaptureQueue,
} from '../src/services/library/capture-queue.server'
import { listItems } from '../src/services/library/items.server'
import type { downloadPostVideos } from '../src/services/media/video-download.server'
import { captureQueueTick } from '../src/services/media/capture-worker.server'
import {
  CaptureStopped,
  downloadPublicPost,
} from '../src/services/media/public-instagram.server'
it('persists a failed attempt outside the rolled-back media transaction without retrying', async () => {
  const pg = new PGlite({ extensions: { vector } })
  try {
    const db = drizzle(pg, { schema }),
      database = db as unknown as ReturnType<typeof getDb>
    await migrate(db, { migrationsFolder: './src/db/migrations' })
    const [item] = await db
      .insert(schema.savedItems)
      .values({
        originalUrl: 'https://www.instagram.com/p/TRACE/',
        canonicalUrl: 'https://www.instagram.com/p/TRACE/',
        source: 'instagram',
      })
      .returning()
    await mutateCaptureQueue(database, 'queue-capture', {
      ids: [item.id],
      refresh: true,
    })
    let calls = 0
    const failed: typeof downloadPublicPost = async (
      _url,
      _fetcher,
      _signal,
      record,
    ) => {
      calls++
      record?.(
        'selectors',
        'checked',
        'public-instagram.server.ts:parsePublicPost',
        { imageElements: 0 },
      )
      throw new CaptureStopped(
        'No uncropped public media is exposed.',
        'missing-media',
      )
    }
    const store = {
      bucket: 'test',
      async put() {
        throw new Error('must not store')
      },
      async get() {
        throw new Error('unused')
      },
      async remove() {},
    } as MediaStore
    expect(await captureQueueTick(database, store, failed)).toBe('skipped')
    expect((await readCaptureQueue(database)).control.paused).toBe(0)
    const rows = await db.select().from(schema.auditEvents)
    const trace = JSON.parse(
      rows.find((x) => x.kind === 'capture_debug')!.detail!,
    )
    expect(trace).toMatchObject({ itemId: item.id, outcome: 'skipped' })
    expect(trace.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ stage: 'selectors' }),
        expect.objectContaining({ stage: 'capture', outcome: 'skipped' }),
      ]),
    )
    expect(await db.select().from(schema.archivedAssets)).toHaveLength(0)
    expect(await captureQueueTick(database, store, failed)).toBe('idle')
    expect(calls).toBe(1)
  } finally {
    await pg.close()
  }
}, 30000)

it('filters and queues missing videos in a collection, then archives the published file', async () => {
  const pg = new PGlite({ extensions: { vector } })
  try {
    const db = drizzle(pg, { schema })
    const database = db as unknown as ReturnType<typeof getDb>
    await migrate(db, { migrationsFolder: './src/db/migrations' })
    const reelUrl = 'https://www.instagram.com/reel/FOOD/'
    const imageUrl = 'https://www.instagram.com/p/PHOTO/'
    const [reel, image] = await db
      .insert(schema.savedItems)
      .values([
        {
          originalUrl: reelUrl,
          canonicalUrl: reelUrl,
          source: 'instagram',
          archiveStatus: 'archived',
        },
        {
          originalUrl: imageUrl,
          canonicalUrl: imageUrl,
          source: 'instagram',
          archiveStatus: 'partial',
        },
      ])
      .returning()
    const [food] = await db
      .insert(schema.collections)
      .values({ name: 'Food' })
      .returning()
    await db.insert(schema.itemCollections).values([
      { itemId: reel.id, collectionId: food.id },
      { itemId: image.id, collectionId: food.id },
    ])
    const matching = (archiveFilter: string) =>
      listItems(
        database,
        '',
        0,
        food.id,
        '',
        'all',
        true,
        'exact',
        'saved-desc',
        undefined,
        'all',
        archiveFilter,
      )

    expect((await matching('incomplete')).selectionIds).toEqual(
      expect.arrayContaining([reel.id, image.id]),
    )
    expect((await matching('missing-video')).selectionIds).toEqual([reel.id])
    const request = { ids: [reel.id, image.id], videoOnly: true }
    expect(
      await mutateCaptureQueue(database, 'queue-capture', request),
    ).toMatchObject({
      total: 1,
      excluded: 1,
      duplicate: false,
    })
    expect(
      await mutateCaptureQueue(database, 'queue-capture', request),
    ).toMatchObject({
      duplicate: true,
    })
    const bytes = Buffer.from('fixture video bytes')
    const download = vi.fn<typeof downloadPostVideos>().mockResolvedValue([
      {
        url: 'https://video.example.com/food.mp4',
        hasAudio: false,
        slide: 0,
        bytes,
        mime: 'video/mp4',
        width: 640,
        height: 360,
        duration: 1,
      },
    ])
    const staticCapture = vi.fn<typeof downloadPublicPost>()
    const store = {
      bucket: 'test',
      put: vi.fn(),
      get: async () => ({ body: new Uint8Array(bytes) }),
    } as unknown as MediaStore

    expect(
      await captureQueueTick(
        database,
        store,
        staticCapture,
        new Date(),
        download,
      ),
    ).toBe('captured')
    expect(download).toHaveBeenCalledExactlyOnceWith(reelUrl)
    expect(staticCapture).not.toHaveBeenCalled()
    expect(store.put).toHaveBeenCalledOnce()
    expect(await db.select().from(schema.archivedAssets)).toEqual([
      expect.objectContaining({
        itemId: reel.id,
        mimeType: 'video/mp4',
        role: 'source-video',
      }),
    ])
    expect((await matching('missing-video')).selectionIds).toEqual([])
  } finally {
    await pg.close()
  }
}, 30000)
