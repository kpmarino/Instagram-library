import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { eq } from 'drizzle-orm'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import { importLink } from '../src/services/ingestion/import-link.server'
import { handleLibrary } from '../src/services/auth/library-http.server'
import { captureQueueTick } from '../src/services/media/capture-worker.server'
import { renderedPostSnapshot } from '../src/services/media/rendered-instagram.server'
const pg = new PGlite({ extensions: { vector } })
const db = drizzle(pg, { schema })
const database = db as unknown as ReturnType<typeof getDb>
const origin = 'http://127.0.0.1:3000'
const url = (index: number) => `https://www.instagram.com/reel/IMPORT${index}/`
const post = (text: string) =>
  handleLibrary(
    new Request(`${origin}/api/library`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'bulk-capture', text }),
    }),
    () => database,
    undefined,
  )
beforeAll(() => migrate(db, { migrationsFolder: './src/db/migrations' }), 30000)
beforeEach(async () => {
  vi.stubEnv('NODE_ENV', 'development')
  await db.delete(schema.captureJobs)
  await db.delete(schema.captureQueue)
  await db.delete(schema.savedItems)
  await db.delete(schema.appSettings)
  await db.delete(schema.collections)
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await pg.close()
})

it('bulk HTTP saves and durably queues Instagram links while retaining per-line results', async () => {
  const response = await post(
    `${url(1)}\nhttps://example.org/page\ninvalid\n${url(1)}\n${url(2)}`,
  )
  expect(response.status).toBe(200)
  const report = await response.json()
  expect(report.counts).toEqual({
    saved: 3,
    duplicate: 1,
    invalid: 1,
    failed: 0,
  })
  expect(report.results.map((r: { capture?: string }) => r.capture)).toEqual([
    'queued',
    'not-needed',
    undefined,
    'pending',
    'queued',
  ])
  const jobs = await db.select().from(schema.captureJobs)
  expect(jobs).toHaveLength(1)
  expect(jobs[0]).toMatchObject({
    name: 'Imported links',
    status: 'queued',
    pacingEnabled: true,
    forceRefresh: false,
  })
  expect(
    (await db.select().from(schema.captureJobItems)).map((r) => r.position),
  ).toEqual([0, 1])
})

it('retries a saved-but-never-queued duplicate without replacing owner data or filing', async () => {
  const [folder] = await db
    .insert(schema.collections)
    .values({ name: 'Original' })
    .returning()
  const [other] = await db
    .insert(schema.collections)
    .values({ name: 'Other' })
    .returning()
  const [item] = await db
    .insert(schema.savedItems)
    .values({
      originalUrl: url(1),
      canonicalUrl: url(1),
      source: 'instagram',
      title: 'Owner title',
      notes: 'Keep notes',
      metadataOverrides: { rating: 4 },
    })
    .returning()
  await db
    .insert(schema.itemCollections)
    .values({ itemId: item.id, collectionId: folder.id })
  expect(await importLink(database, { url: url(1) }, other.id)).toMatchObject({
    created: false,
    capture: 'queued',
  })
  expect(await importLink(database, { url: url(1) }, other.id)).toMatchObject({
    created: false,
    capture: 'pending',
  })
  expect((await db.select().from(schema.savedItems))[0]).toMatchObject({
    title: 'Owner title',
    notes: 'Keep notes',
    metadataOverrides: { rating: 4 },
  })
  expect(await db.select().from(schema.itemCollections)).toEqual([
    { itemId: item.id, collectionId: folder.id },
  ])
  expect(await db.select().from(schema.captureJobItems)).toHaveLength(1)
})

it('keeps pauses and settings while appending bounded import jobs', async () => {
  await db.insert(schema.captureQueue).values({
    id: 1,
    paused: 1,
    stopReason: 'Review source access',
    stopCategory: 'restriction',
  })
  await db
    .insert(schema.appSettings)
    .values({ id: 1, preferences: { capturePauseMinutes: 35 } })
  for (let index = 0; index < 251; index++)
    await importLink(database, { url: url(index) }, null)
  const jobs = await db.select().from(schema.captureJobs)
  expect(jobs).toHaveLength(2)
  expect(jobs.every((j) => j.cooldownMinutes === 35 && j.pacingEnabled)).toBe(
    true,
  )
  const items = await db.select().from(schema.captureJobItems)
  expect(
    jobs
      .map((j) => items.filter((i) => i.jobId === j.id).length)
      .sort((a, b) => a - b),
  ).toEqual([1, 250])
  expect((await db.select().from(schema.captureQueue))[0]).toMatchObject({
    paused: 1,
    stopReason: 'Review source access',
    stopCategory: 'restriction',
  })
})

it('reports capture disabled and can enqueue the duplicate after capture is enabled', async () => {
  await db
    .insert(schema.appSettings)
    .values({ id: 1, featureFlags: { capture: false } })
  expect(await importLink(database, { url: url(1) }, null)).toMatchObject({
    created: true,
    capture: 'disabled',
  })
  expect(await db.select().from(schema.captureJobs)).toHaveLength(0)
  await db.update(schema.appSettings).set({ featureFlags: {} })
  expect(await importLink(database, { url: url(1) }, null)).toMatchObject({
    created: false,
    capture: 'queued',
  })
})

it('rolls back a link and collection placement if its capture cannot be scheduled', async () => {
  await db.insert(schema.captureJobs).values(
    Array.from({ length: 100 }, (_, i) => ({
      scope: `full:${i}`,
      name: 'Full queue',
    })),
  )
  const response = await post(url(1))
  const report = await response.json()
  expect(report.results[0].error).toContain('capture queue is full')
  expect(report.counts).toEqual({
    saved: 0,
    duplicate: 0,
    invalid: 0,
    failed: 1,
  })
  expect(await db.select().from(schema.savedItems)).toHaveLength(0)
  expect(await db.select().from(schema.captureJobItems)).toHaveLength(0)
})

it('does not append to active jobs or automatically retry restrictions', async () => {
  const first = await importLink(database, { url: url(1) }, null)
  const [job] = await db.select().from(schema.captureJobs)
  await db
    .update(schema.captureJobs)
    .set({ status: 'active' })
    .where(eq(schema.captureJobs.id, job.id))
  await db.update(schema.captureJobItems).set({ status: 'captured' })
  expect(await importLink(database, { url: url(1) }, null)).toMatchObject({
    capture: 'not-needed',
  })
  await importLink(database, { url: url(2) }, null)
  expect(await db.select().from(schema.captureJobs)).toHaveLength(2)
  expect(
    (await db.select().from(schema.captureJobItems)).filter(
      (i) => i.jobId === job.id,
    ),
  ).toHaveLength(1)
  await db
    .update(schema.captureJobs)
    .set({ status: 'completed' })
    .where(eq(schema.captureJobs.id, job.id))
  await db
    .update(schema.captureJobItems)
    .set({
      status: 'skipped',
      issue: {
        category: 'restriction',
        reason: 'Age restricted',
        recovery: 'review',
        recordedAt: new Date().toISOString(),
      },
    })
    .where(eq(schema.captureJobItems.itemId, first.item.id))
  expect(await importLink(database, { url: url(1) }, null)).toMatchObject({
    capture: 'review',
  })
  expect(
    (await db.select().from(schema.captureJobItems)).filter(
      (i) => i.itemId === first.item.id,
    ),
  ).toHaveLength(1)
})

it('processes an imported Reel through the existing queue worker and stores recorded video', async () => {
  expect((await post(url(1))).status).toBe(200)
  const fixture = await readFile(
    new URL('./fixtures/short-playback.webm', import.meta.url),
  )
  const source = renderedPostSnapshot(
    `<meta property="og:url" content="${url(1)}"><main><video></video></main>`,
    url(1),
    undefined,
    true,
  )
  const store = {
    bucket: 'fixture',
    put: vi.fn(),
    get: vi.fn(),
    remove: vi.fn(),
  }
  expect(
    await captureQueueTick(database, store, async () => ({
      ...source,
      stopReason: undefined,
      files: [
        {
          mime: 'video/webm',
          bytes: fixture,
          originalUrl: url(1),
          role: 'recorded-playback',
        },
      ],
    })),
  ).toBe('captured')
  expect(store.put).toHaveBeenCalledWith(
    expect.any(String),
    fixture,
    'video/webm',
    expect.any(AbortSignal),
  )
  expect((await db.select().from(schema.archivedAssets))[0]).toMatchObject({
    role: 'recorded-playback',
    mimeType: 'video/webm',
    byteSize: fixture.length,
  })
  expect((await db.select().from(schema.captureJobItems))[0].status).toBe(
    'captured',
  )
})

it('keeps import order after a queued post is permanently removed', async () => {
  await importLink(database, { url: url(1) }, null)
  const middle = await importLink(database, { url: url(2) }, null)
  await importLink(database, { url: url(3) }, null)
  await db
    .delete(schema.savedItems)
    .where(eq(schema.savedItems.id, middle.item.id))
  const last = await importLink(database, { url: url(4) }, null)
  const [queued] = await db
    .select()
    .from(schema.captureJobItems)
    .where(eq(schema.captureJobItems.itemId, last.item.id))
  expect(queued.position).toBe(3)
})
