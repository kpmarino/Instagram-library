import { createHash } from 'node:crypto'
import { beforeAll, afterAll, beforeEach, it, expect, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { eq } from 'drizzle-orm'
import sharp from 'sharp'
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import {
  mutateCaptureQueue,
  readCaptureQueue,
} from '../src/services/library/capture-queue.server'
import { captureQueueTick } from '../src/services/media/capture-worker.server'
import {
  CaptureStopped,
  parsePublicPost,
  type downloadPublicPost,
} from '../src/services/media/public-instagram.server'
import { listItems } from '../src/services/library/items.server'
import { classifyBrowserMedia } from '../src/domain/media/classification'
import { imageRetryPlan } from '../src/services/library/capture-image-retry.server'
const pg = new PGlite({ extensions: { vector } }),
  db = drizzle(pg, { schema }),
  database = db as unknown as ReturnType<typeof getDb>
const future = new Date('2030-01-01'),
  store = { bucket: 'test', put: vi.fn(), get: vi.fn(), remove: vi.fn() }
let seq = 0
beforeAll(() => migrate(db, { migrationsFolder: './src/db/migrations' }), 30000)
afterAll(() => pg.close())
beforeEach(async () => {
  await db.delete(schema.captureJobs)
  await db.delete(schema.captureQueue)
  store.put.mockReset()
})
async function objects(n = 2) {
  return db
    .insert(schema.savedItems)
    .values(
      Array.from({ length: n }, () => ({
        source: 'instagram',
        originalUrl: `https://www.instagram.com/p/QATEST${++seq}/`,
        canonicalUrl: `https://www.instagram.com/p/QATEST${seq}/`,
        title: 'Owner title',
        notes: 'Owner notes',
      })),
    )
    .returning()
}
async function queue(ids: string[]) {
  return (await mutateCaptureQueue(database, 'queue-capture', {
    ids,
    refresh: true,
  })) as { id: string }
}
const success: typeof downloadPublicPost = async () => ({
  ...parsePublicPost(
    '<meta property="og:url" content="https://www.instagram.com/p/OK/"><article><img src="https://a.cdninstagram.com/full.jpg"></article>',
    'https://www.instagram.com/p/OK/',
  ),
  files: [
    {
      bytes: Buffer.from('bytes'),
      mime: 'image/jpeg',
      originalUrl: 'https://a.cdninstagram.com/full.jpg',
    },
  ],
  stopReason: undefined,
})
it('persists ordinary failures, continues in selection order, and only explicitly retries affected objects', async () => {
  const items = await objects(),
    job = await queue(items.map((i) => i.id))
  let calls = 0
  const download: typeof downloadPublicPost = async (...args) => {
    if (++calls === 1)
      throw new CaptureStopped('No image exposed', 'missing-media')
    return success(...args)
  }
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'skipped',
  )
  let q = await readCaptureQueue(database)
  expect(q.control.paused).toBe(0)
  expect(q.report[0]).toMatchObject({
    itemId: items[0].id,
    issue: { category: 'missing-media' },
    status: 'skipped',
  })
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'captured',
  )
  q = await readCaptureQueue(database)
  expect(q.jobs[0]).toMatchObject({
    captured: 1,
    skipped: 1,
    pending: 0,
    status: 'completed',
  })
  expect((await readCaptureQueue(database)).report).toEqual(q.report)
  await expect(
    mutateCaptureQueue(database, 'queue-retry', {
      jobId: job.id,
      ids: [items[1].id],
    }),
  ).rejects.toThrow('affected')
  const retry = (await mutateCaptureQueue(database, 'queue-retry', {
    jobId: job.id,
    ids: [items[0].id],
  })) as { id: string }
  expect(
    (await readCaptureQueue(database)).jobs.find((j) => j.id === retry.id)
      ?.retryOf,
  ).toBe(job.id)
  expect(
    (
      await db
        .select()
        .from(schema.savedItems)
        .where(eq(schema.savedItems.id, items[0].id))
    )[0],
  ).toMatchObject({ title: 'Owner title', notes: 'Owner notes' })
  expect(calls).toBe(2)
})

it('previews image-only failures read-only and retries them in report order without resuming or changing owner data', async () => {
  const items = await objects(7)
  const [job] = await db
    .insert(schema.captureJobs)
    .values({
      scope: 'all',
      name: 'Image failures',
      status: 'completed',
      pacingEnabled: true,
      cooldownMinutes: 30,
    })
    .returning()
  const issue = {
    category: 'missing-media',
    reason: 'No image',
    recovery: 'images' as const,
    recordedAt: future.toISOString(),
  }
  await db.insert(schema.captureJobItems).values(
    items.map((item, index) => ({
      jobId: job.id,
      itemId: item.id,
      position: 6 - index,
      status: index === 3 ? 'captured' : 'skipped',
      issue:
        index === 1
          ? { ...issue, recovery: 'video' as const }
          : index === 2
            ? { ...issue, category: 'source-unavailable' }
            : index === 6
              ? { ...issue, resolvedAt: future.toISOString() }
              : issue,
    })),
  )
  await db
    .update(schema.savedItems)
    .set({ deletedAt: future })
    .where(eq(schema.savedItems.id, items[4].id))
  const control = {
    id: 1,
    paused: 1,
    stopCategory: 'restriction',
    stopReason: 'Review source restriction',
    nextPostAt: future,
  }
  await db.insert(schema.captureQueue).values(control)
  const plan = await imageRetryPlan(database, job.id)
  expect(plan.items.map((item) => item.itemId)).toEqual([
    items[5].id,
    items[0].id,
  ])
  expect(await db.select().from(schema.captureJobs)).toHaveLength(1)
  const retry = await mutateCaptureQueue(database, 'queue-retry', {
    jobId: job.id,
    ids: plan.items.map((item) => item.itemId),
  })
  const same = await mutateCaptureQueue(database, 'queue-retry', {
    jobId: job.id,
    ids: plan.items.map((item) => item.itemId),
  })
  expect(same?.duplicate).toBe(true)
  expect(same?.id).toBe(retry?.id)
  expect((await db.select().from(schema.captureQueue))[0]).toMatchObject(
    control,
  )
  expect(
    (await db.select().from(schema.captureJobs)).find(
      (row) => row.id === retry?.id,
    ),
  ).toMatchObject({
    retryOf: job.id,
    forceRefresh: true,
    pacingEnabled: true,
    cooldownMinutes: 30,
  })
  expect(
    (
      await db
        .select()
        .from(schema.captureJobItems)
        .where(eq(schema.captureJobItems.jobId, retry!.id as string))
        .orderBy(schema.captureJobItems.position)
    ).map((row) => row.itemId),
  ).toEqual([items[5].id, items[0].id])
  expect(
    await db
      .select()
      .from(schema.captureJobItems)
      .where(eq(schema.captureJobItems.jobId, job.id)),
  ).toHaveLength(7)
  expect(
    (
      await db
        .select()
        .from(schema.savedItems)
        .where(eq(schema.savedItems.id, items[0].id))
    )[0],
  ).toMatchObject({ title: 'Owner title', notes: 'Owner notes' })
})

it('does not plan retries from an unfinished capture run', async () => {
  const items = await objects(1),
    job = await queue(items.map((item) => item.id))
  await expect(imageRetryPlan(database, job.id)).rejects.toThrow(
    'Finish or cancel',
  )
})
it('halts source restrictions and does not turn a pacing override into restriction bypass', async () => {
  const items = await objects()
  await queue(items.map((i) => i.id))
  const denied = vi.fn<typeof downloadPublicPost>(async () => {
    throw new CaptureStopped('Challenge', 'restriction')
  })
  expect(await captureQueueTick(database, store, denied, future)).toBe(
    'blocked',
  )
  expect((await readCaptureQueue(database)).control.stopCategory).toBe(
    'restriction',
  )
  await expect(
    mutateCaptureQueue(database, 'queue-skip-wait', {}),
  ).rejects.toThrow('Review')
  await expect(
    mutateCaptureQueue(database, 'queue-resume-now', {}),
  ).rejects.toThrow('Review')
  expect(await captureQueueTick(database, store, denied, future)).toBe('idle')
  expect(denied).toHaveBeenCalledOnce()
})
it('persists one-time manual overrides, keeps future pacing, and leaves configuration unchanged', async () => {
  const items = await objects()
  await queue(items.map((i) => i.id))
  await db
    .update(schema.captureQueue)
    .set({ nextPostAt: future, nextCollectionAt: future })
  await mutateCaptureQueue(database, 'queue-pause', {})
  await mutateCaptureQueue(database, 'queue-resume-now', {})
  let q = await readCaptureQueue(database)
  expect(q.control.paused).toBe(0)
  expect(q.control.nextPostAt!.getTime()).toBeLessThan(Date.now() + 1000)
  expect((await readCaptureQueue(database)).control.nextPostAt).toEqual(
    q.control.nextPostAt,
  )
  await captureQueueTick(database, store, success)
  q = await readCaptureQueue(database)
  expect(q.control.nextPostAt!.getTime()).toBeGreaterThan(Date.now())
  await mutateCaptureQueue(database, 'queue-skip-wait', {})
  expect(
    (await readCaptureQueue(database)).control.nextPostAt!.getTime(),
  ).toBeLessThan(Date.now() + 1000)
  expect(q.jobs[0].pacingEnabled).toBe(true)
})
it('does not count a video cover as captured video; records video recovery', async () => {
  const [item] = await objects(1)
  await queue([item.id])
  const cover: typeof downloadPublicPost = async (...args) => ({
    ...(await success(...args)),
    contentType: 'video',
  })
  expect(await captureQueueTick(database, store, cover, future)).toBe('skipped')
  const q = await readCaptureQueue(database)
  expect(q.jobs[0]).toMatchObject({ captured: 0, skipped: 1 })
  expect(q.report[0].issue).toMatchObject({
    category: 'video-needed',
    recovery: 'video',
  })
  expect(
    await db
      .select()
      .from(schema.archivedAssets)
      .where(eq(schema.archivedAssets.itemId, item.id)),
  ).toHaveLength(1)
})
it('keeps successful bytes and pauses after a storage failure', async () => {
  const [item] = await objects(1)
  await queue([item.id])
  store.put.mockRejectedValueOnce(Error('disk'))
  expect(await captureQueueTick(database, store, success, future)).toBe(
    'blocked',
  )
  expect((await readCaptureQueue(database)).control.stopCategory).toBe(
    'local-failure',
  )
  expect((await readCaptureQueue(database)).jobs[0].captured).toBe(0)
})
it('cancels queued and active jobs directly, retaining captured files and pending counts', async () => {
  const items = await objects()
  const job = await queue(items.map((i) => i.id))
  await captureQueueTick(database, store, success, future)
  await mutateCaptureQueue(database, 'queue-cancel', { id: job.id })
  const q = await readCaptureQueue(database)
  expect(q.jobs[0]).toMatchObject({
    status: 'cancelled',
    captured: 1,
    pending: 1,
  })
  expect(
    await db
      .select()
      .from(schema.archivedAssets)
      .where(eq(schema.archivedAssets.itemId, items[0].id)),
  ).toHaveLength(1)
  expect(await captureQueueTick(database, store, vi.fn(), future)).toBe('idle')
})
it('separates mixed, confirmed video-only and unknown classifications; filters before select all/pagination', async () => {
  expect(
    classifyBrowserMedia({
      method: 'browser-cdn',
      assets: [{ kind: 'image' }, { kind: 'video-cover' }],
    }),
  ).toBe('mixed')
  expect(
    classifyBrowserMedia({
      method: 'browser-cdn',
      assets: [{ kind: 'video-cover' }],
      visitedSlides: 1,
      reachedEnd: true,
    }),
  ).toBe('video-only')
  expect(
    classifyBrowserMedia({
      method: 'browser-cdn',
      assets: [{ kind: 'video-cover' }],
    }),
  ).toBe('video-or-mixed')
  expect(
    classifyBrowserMedia({
      method: 'browser-cdn',
      assets: [{ kind: 'image' }],
    }),
  ).toBe('unknown')
  const rows = await objects(3)
  for (const [i, type] of ['mixed', 'image-only', 'unknown'].entries())
    await db
      .update(schema.savedItems)
      .set({ sourceMetadata: { mediaClassification: type } })
      .where(eq(schema.savedItems.id, rows[i].id))
  for (const [i, filter] of ['video', 'non-video', 'unknown'].entries()) {
    const result = await listItems(
      database,
      '',
      0,
      'all',
      '',
      'all',
      true,
      'exact',
      'saved-desc',
      rows.map((i) => i.id),
      filter,
    )
    expect(result.selectionIds).toEqual([rows[i].id])
    expect(result.total).toBe(1)
  }
})
it('round-trips actual full-size image bytes through local storage without resizing', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'capture-roundtrip-'))
  try {
    const [item] = await objects(1)
    await queue([item.id])
    const bytes = await sharp({
      create: { width: 1440, height: 1920, channels: 3, background: '#abcdef' },
    })
      .jpeg()
      .toBuffer()
    const files = new Map<string, string>()
    const disk = {
      ...store,
      put: async (key: string, data: Uint8Array) => {
        const path = join(dir, String(files.size))
        files.set(key, path)
        await writeFile(path, data)
      },
    }
    const photo: typeof downloadPublicPost = async (...args) => ({
      ...(await success(...args)),
      files: [
        {
          bytes,
          mime: 'image/jpeg',
          originalUrl: 'https://a.cdninstagram.com/full.jpg',
        },
      ],
    })
    expect(await captureQueueTick(database, disk, photo, future)).toBe(
      'captured',
    )
    const [asset] = await db
      .select()
      .from(schema.archivedAssets)
      .where(eq(schema.archivedAssets.itemId, item.id))
    const saved = await readFile(files.get(asset.objectKey)!)
    expect(saved).toEqual(bytes)
    expect(await sharp(saved).metadata()).toMatchObject({
      width: 1440,
      height: 1920,
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

it('records a finishing in-flight result after cancellation without advancing the cancelled run', async () => {
  const [item] = await objects(1),
    job = await queue([item.id])
  await mutateCaptureQueue(database, 'queue-next', {}, future)
  await db.insert(schema.archivedAssets).values({
    itemId: item.id,
    bucket: 'test',
    objectKey: 'inflight-finished',
    role: 'source-image',
    mimeType: 'image/jpeg',
    byteSize: 20,
    sha256: '1'.repeat(64),
  })
  await mutateCaptureQueue(database, 'queue-cancel', { id: job.id })
  await mutateCaptureQueue(database, 'queue-finish-post', {
    jobId: job.id,
    itemId: item.id,
    outcome: 'captured',
  })
  expect((await readCaptureQueue(database)).jobs[0]).toMatchObject({
    status: 'cancelled',
    captured: 1,
    pending: 0,
  })
})

async function retained(itemId: string, changes = {}) {
  const bytes = await sharp({
    create: { width: 12, height: 18, channels: 3, background: '#abcabc' },
  })
    .png()
    .toBuffer()
  const [asset] = await db
    .insert(schema.archivedAssets)
    .values({
      itemId,
      bucket: 'test',
      objectKey: `retained-${itemId}`,
      role: 'source-image',
      mimeType: 'image/png',
      byteSize: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      originalUrl: 'https://a.cdninstagram.com/full.png?oe=expired',
      createdAt: new Date('2001-01-01'),
      ...changes,
    })
    .returning()
  store.get.mockImplementation(async () => ({
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(bytes)
        controller.close()
      },
    }),
  }))
  return asset
}
it('validates and reuses uncropped images from any prior run even in a forced retry, with no source request or rewrite', async () => {
  const [item] = await objects(1)
  await retained(item.id)
  const first = await queue([item.id])
  await mutateCaptureQueue(database, 'queue-next', {}, future)
  await mutateCaptureQueue(database, 'queue-finish-post', {
    jobId: first.id,
    itemId: item.id,
    outcome: 'skipped',
    issue: {
      category: 'missing-media',
      reason: 'Old failure',
      recovery: 'images',
      recordedAt: future.toISOString(),
    },
  })
  await mutateCaptureQueue(database, 'queue-retry', {
    jobId: first.id,
    ids: [item.id],
  })
  const download = vi.fn<typeof downloadPublicPost>()
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'captured',
  )
  expect(download).not.toHaveBeenCalled()
  expect(store.get).toHaveBeenCalled()
  expect(store.put).not.toHaveBeenCalled()
  const q = await readCaptureQueue(database)
  expect(q.jobs.find((j) => j.retryOf === first.id)).toMatchObject({
    captured: 1,
    attention: 0,
  })
  expect(
    (
      await db
        .select()
        .from(schema.savedItems)
        .where(eq(schema.savedItems.id, item.id))
    )[0],
  ).toMatchObject({
    title: item.title,
    notes: item.notes,
    savedAt: item.savedAt,
  })
})
it.each(['preview', 'cropped', 'disabled', 'corrupt', 'missing'])(
  'does not reuse %s stored image evidence',
  async (kind) => {
    const [item] = await objects(1)
    await retained(
      item.id,
      kind === 'preview'
        ? { role: 'preview' }
        : kind === 'cropped'
          ? {
              originalUrl:
                'https://a.cdninstagram.com/full.png?stp=c0.0.100.100a',
            }
          : kind === 'disabled'
            ? { disabledAt: future }
            : kind === 'corrupt'
              ? { sha256: '0'.repeat(64) }
              : {},
    )
    if (kind === 'missing')
      store.get.mockRejectedValueOnce(
        Object.assign(new Error('missing'), { name: 'NoSuchKey' }),
      )
    await queue([item.id])
    const download = vi.fn(success)
    expect(await captureQueueTick(database, store, download, future)).toBe(
      'captured',
    )
    expect(download).toHaveBeenCalledOnce()
  },
)
it('keeps local storage outages blocking instead of assuming a retained image is valid', async () => {
  const [item] = await objects(1)
  await retained(item.id)
  store.get.mockRejectedValueOnce(Error('storage unavailable'))
  await queue([item.id])
  const download = vi.fn(success)
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'blocked',
  )
  expect(download).not.toHaveBeenCalled()
})
it('keeps missing carousel slides actionable without repeating a false no-image claim', async () => {
  const [item] = await objects(1)
  await retained(item.id)
  await db
    .update(schema.savedItems)
    .set({ sourceMetadata: { carouselNeedsBrowser: true, missingImages: 2 } })
    .where(eq(schema.savedItems.id, item.id))
  await queue([item.id])
  const download = vi.fn<typeof downloadPublicPost>(async () => {
    throw new CaptureStopped('No uncropped image', 'missing-media')
  })
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'skipped',
  )
  expect(download).toHaveBeenCalledOnce()
  expect((await readCaptureQueue(database)).report[0].issue).toMatchObject({
    category: 'incomplete',
    reason: expect.stringContaining('previously saved uncropped'),
  })
})
it('does not treat retained covers as captured videos', async () => {
  const [item] = await objects(1)
  await retained(item.id)
  await db
    .update(schema.savedItems)
    .set({ contentType: 'video' })
    .where(eq(schema.savedItems.id, item.id))
  await queue([item.id])
  const download = vi.fn(async (...args: Parameters<typeof success>) => ({
    ...(await success(...args)),
    contentType: 'video',
  }))
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'skipped',
  )
  expect(download).toHaveBeenCalledOnce()
  expect((await readCaptureQueue(database)).report[0].issue).toMatchObject({
    category: 'video-needed',
  })
})
it('ignores deleted source posts, leaves no retry issue and continues to the next post', async () => {
  const items = await objects()
  await queue(items.map((i) => i.id))
  const download = vi
    .fn<typeof downloadPublicPost>()
    .mockRejectedValueOnce(new CaptureStopped('Post deleted', 'source-deleted'))
    .mockImplementation(success)
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'skipped',
  )
  let q = await readCaptureQueue(database)
  expect(q.report).toEqual([])
  expect(q.jobs[0]).toMatchObject({ skipped: 1, attention: 0, pending: 1 })
  expect(q.control.paused).toBe(0)
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'captured',
  )
  q = await readCaptureQueue(database)
  expect(q.jobs[0]).toMatchObject({ status: 'completed', attention: 0 })
})
it('reuses a completed browser carousel but reacquires when any recorded slide is missing', async () => {
  const [item] = await objects(1)
  await retained(item.id)
  const metadata = {
    carouselNeedsBrowser: true,
    missingImages: 1,
    browserCapture: {
      method: 'browser-cdn',
      reachedEnd: true,
      assets: [{ kind: 'image' }],
    },
  }
  await db
    .update(schema.savedItems)
    .set({ sourceMetadata: metadata })
    .where(eq(schema.savedItems.id, item.id))
  await queue([item.id])
  const download = vi.fn(success)
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'captured',
  )
  expect(download).not.toHaveBeenCalled()
  await db
    .update(schema.savedItems)
    .set({
      sourceMetadata: {
        ...metadata,
        browserCapture: {
          ...metadata.browserCapture,
          assets: [{ kind: 'image' }, { kind: 'image' }],
        },
      },
    })
    .where(eq(schema.savedItems.id, item.id))
  await queue([item.id])
  await captureQueueTick(database, store, download, future)
  expect(download).toHaveBeenCalledOnce()
})
it('uses the rendered downloader by default and persists its acquisition provenance', async () => {
  const renderer =
    await import('../src/services/media/rendered-instagram.server')
  const [item] = await objects(1)
  await queue([item.id])
  const spy = vi
    .spyOn(renderer, 'downloadRenderedPost')
    .mockImplementation(async (...args) => {
      const source = await success(args[0], args[1], args[2], args[3])
      return {
        ...source,
        metadata: { ...source.metadata, renderedBrowser: true },
      }
    })
  try {
    expect(await captureQueueTick(database, store, undefined, future)).toBe(
      'captured',
    )
    expect(spy).toHaveBeenCalledOnce()
    const [saved] = await db
      .select()
      .from(schema.savedItems)
      .where(eq(schema.savedItems.id, item.id))
    expect(saved.sourceMetadata.publicCapture).toMatchObject({
      method: 'rendered-page',
    })
  } finally {
    spy.mockRestore()
  }
})
it('finishes a traversed image carousel and reuses all its stored files on a later run', async () => {
  const [item] = await objects(1)
  await db
    .update(schema.savedItems)
    .set({ sourceMetadata: { carouselNeedsBrowser: true, missingImages: 3 } })
    .where(eq(schema.savedItems.id, item.id))
  const files = await Promise.all(
    ['#123456', '#abcdef'].map(async (color, index) => ({
      bytes: await sharp({
        create: { width: 32, height: 48, channels: 3, background: color },
      })
        .png()
        .toBuffer(),
      mime: 'image/png',
      originalUrl: `https://a.cdninstagram.com/carousel-${index}.png?oh=unchanged`,
    })),
  )
  const stored = new Map<string, Buffer>()
  store.put.mockImplementation(async (key, bytes) => {
    stored.set(key, Buffer.from(bytes))
  })
  store.get.mockImplementation(async (_bucket, key) => ({
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(stored.get(key)!)
        controller.close()
      },
    }),
  }))
  const download = vi.fn<typeof downloadPublicPost>(async (...args) => {
    const result = await success(...args)
    return {
      ...result,
      files,
      metadata: {
        ...result.metadata,
        renderedBrowser: true,
        carouselNeedsBrowser: false,
        missingImages: 0,
        carouselWalk: {
          visitedSlides: 2,
          reachedEnd: true,
          reason: '',
          assets: files.map((f, slide) => ({
            url: f.originalUrl,
            kind: 'image',
            slide,
          })),
        },
      },
    }
  })
  await queue([item.id])
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'captured',
  )
  expect((await readCaptureQueue(database)).report).toEqual([])
  const [saved] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, item.id))
  expect(saved.sourceMetadata).toMatchObject({
    missingImages: 0,
    carouselNeedsBrowser: false,
    carouselWalk: { reachedEnd: true, visitedSlides: 2 },
  })
  expect(saved).toMatchObject({ title: item.title, notes: item.notes })
  await queue([item.id])
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'captured',
  )
  expect(download).toHaveBeenCalledOnce()
  expect(store.put).toHaveBeenCalledTimes(2)
})
it('reports a traversed mixed carousel as needing actual video and updates its classification', async () => {
  const [item] = await objects(1)
  await db
    .update(schema.savedItems)
    .set({ sourceMetadata: { mediaClassification: 'image-only' } })
    .where(eq(schema.savedItems.id, item.id))
  await queue([item.id])
  const download: typeof downloadPublicPost = async (...args) => {
    const result = await success(...args)
    return {
      ...result,
      contentType: 'mixed',
      metadata: {
        ...result.metadata,
        renderedBrowser: true,
        mediaClassification: 'mixed',
        carouselNeedsBrowser: false,
        missingImages: 0,
      },
    }
  }
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'skipped',
  )
  expect((await readCaptureQueue(database)).report[0].issue).toMatchObject({
    category: 'video-needed',
  })
  expect(
    (
      await db
        .select()
        .from(schema.savedItems)
        .where(eq(schema.savedItems.id, item.id))
    )[0].sourceMetadata.mediaClassification,
  ).toBe('mixed')
})

it('reconciles old attention against later captures and recordings without rewriting history', async () => {
  const items = await objects(3)
  const [old] = await db
    .insert(schema.captureJobs)
    .values({
      scope: 'all',
      name: 'Old failures',
      status: 'completed',
      createdAt: new Date('2020-01-01'),
      finishedAt: new Date('2021-01-02'),
    })
    .returning()
  const issue = {
    category: 'missing-media',
    reason: 'Old missing media',
    recovery: 'images' as const,
    recordedAt: '2021-01-01T00:00:00.000Z',
  }
  await db.insert(schema.captureJobItems).values(
    items.map((item, index) => ({
      jobId: old.id,
      itemId: item.id,
      position: index,
      status: 'skipped',
      issue:
        index === 0
          ? { ...issue, category: 'video-needed', recovery: 'video' as const }
          : issue,
    })),
  )
  const [later] = await db
    .insert(schema.captureJobs)
    .values({
      scope: 'later',
      name: 'Later success',
      status: 'completed',
      createdAt: new Date('2023-01-01'),
      finishedAt: new Date('2023-01-02'),
    })
    .returning()
  await db.insert(schema.captureJobItems).values(
    items.slice(1).map((item, index) => ({
      jobId: later.id,
      itemId: item.id,
      position: index,
      status: 'captured',
    })),
  )
  await db.insert(schema.archivedAssets).values(
    items.map((item, index) => ({
      itemId: item.id,
      bucket: 'test',
      objectKey: `reconcile-${item.id}`,
      role: index === 0 ? 'recorded-playback' : 'source-image',
      mimeType: index === 0 ? 'video/mp4' : 'image/jpeg',
      byteSize: 100,
      sha256: 'a'.repeat(64),
      originalUrl:
        index === 0
          ? null
          : `https://scontent-iad6-1.cdninstagram.com/photo.jpg${index === 2 ? '?stp=dst-jpg_s640x640' : ''}`,
      createdAt: new Date('2022-01-01'),
    })),
  )
  const result = await readCaptureQueue(database)
  expect(result.history.find((job) => job.id === old.id)?.attention).toBe(1)
  expect(
    result.report.filter(
      (row) => row.jobId === old.id && row.issue?.resolvedAt,
    ),
  ).toHaveLength(2)
  const stored = await db
    .select()
    .from(schema.captureJobItems)
    .where(eq(schema.captureJobItems.jobId, old.id))
  expect(
    stored.every((row) => row.status === 'skipped' && !row.issue?.resolvedAt),
  ).toBe(true)
  await expect(
    mutateCaptureQueue(database, 'queue-retry', {
      jobId: old.id,
      ids: [items[0].id],
    }),
  ).rejects.toThrow('affected')
  const plan = await imageRetryPlan(database, old.id)
  expect(plan.items.map((row) => row.itemId)).toEqual([items[2].id])
  const [newer] = await db
    .insert(schema.captureJobs)
    .values({
      scope: 'newer',
      name: 'New failure',
      status: 'completed',
      createdAt: new Date('2024-01-01'),
    })
    .returning()
  await db.insert(schema.captureJobItems).values({
    jobId: newer.id,
    itemId: items[1].id,
    position: 0,
    status: 'skipped',
    issue: { ...issue, recordedAt: '2024-01-01T00:00:00.000Z' },
  })
  expect(
    (await readCaptureQueue(database)).history.find(
      (job) => job.id === newer.id,
    )?.attention,
  ).toBe(1)
})

it('records video after reusing a cover and saves playback provenance without replacing owner metadata', async () => {
  const [item] = await objects(1)
  await retained(item.id)
  await db
    .update(schema.savedItems)
    .set({ contentType: 'video' })
    .where(eq(schema.savedItems.id, item.id))
  const job = await queue([item.id])
  const download = vi.fn(async (...args: Parameters<typeof success>) => ({
    ...(await success(...args)),
    contentType: 'video',
    files: [
      {
        bytes: Buffer.from('recorded-video-bytes'),
        mime: 'video/webm',
        originalUrl: item.originalUrl,
        role: 'recorded-playback' as const,
      },
    ],
  }))
  expect(await captureQueueTick(database, store, download, future)).toBe(
    'captured',
  )
  expect(download).toHaveBeenCalledOnce()
  const assets = await db
    .select()
    .from(schema.archivedAssets)
    .where(eq(schema.archivedAssets.itemId, item.id))
  expect(assets).toHaveLength(2)
  expect(assets.find((asset) => asset.mimeType === 'video/webm')).toMatchObject(
    { role: 'recorded-playback', originalUrl: item.originalUrl },
  )
  const saved = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, item.id))
  expect(saved[0]).toMatchObject({ title: 'Owner title', notes: 'Owner notes' })
  expect(
    (await readCaptureQueue(database)).jobs.find((row) => row.id === job.id),
  ).toMatchObject({ captured: 1, attention: 0 })
})
