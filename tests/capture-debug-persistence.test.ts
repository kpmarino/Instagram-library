import { it, expect } from 'vitest'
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
