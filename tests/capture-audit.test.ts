import { it, expect, beforeAll, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import sharp from 'sharp'
import { createHash } from 'node:crypto'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import { auditCaptures } from '../src/services/library/capture-audit.server'
import { captureCompleteness } from '../src/domain/media/capture-completeness'
import { imageDimensions } from '../src/services/media/image-dimensions.server'
const pg = new PGlite({ extensions: { vector } }),
  db = drizzle(pg, { schema })
let bytes: Buffer
beforeAll(async () => {
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  bytes = await sharp({
    create: { width: 80, height: 120, channels: 3, background: '#fff' },
  })
    .png()
    .toBuffer()
}, 30000)
afterAll(() => pg.close())
it('audits local bytes, backfills measured dimensions, excludes deleted posts and identifies pending repairs', async () => {
  const ids: string[] = []
  for (let n = 0; n < 5; n++) {
    const [item] = await db
      .insert(schema.savedItems)
      .values({
        source: 'instagram',
        originalUrl: `https://www.instagram.com/p/AUDIT${n}/`,
        canonicalUrl: `https://www.instagram.com/p/AUDIT${n}/`,
        contentType: 'image',
        sourceMetadata: { carouselNeedsBrowser: false },
      })
      .returning()
    ids.push(item.id)
    await db.insert(schema.archivedAssets).values({
      itemId: item.id,
      bucket: 'test',
      objectKey: String(n),
      mimeType: 'image/png',
      byteSize: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      role: n === 1 ? 'original' : 'source-image',
      originalUrl: `https://a.cdninstagram.com/image${n}.png${n === 1 ? '?stp=c0.0.80.80a_s640x640' : ''}`,
    })
  }
  await db.insert(schema.auditEvents).values({
    kind: 'capture_debug',
    detail: JSON.stringify({
      itemId: ids[3],
      events: [{ outcome: 'source-deleted' }],
    }),
  })
  const [job] = await db
    .insert(schema.captureJobs)
    .values({ scope: 'all', name: 'Pending' })
    .returning()
  await db
    .insert(schema.captureJobItems)
    .values({ jobId: job.id, itemId: ids[1], position: 0 })
  const store = {
    bucket: 'test',
    put: async () => {},
    remove: async () => {},
    get: async (_bucket: string, key: string) => {
      if (key === '2')
        throw Object.assign(Error('missing'), { name: 'NoSuchKey' })
      if (key === '4')
        return { body: new Response(new Uint8Array(bytes.length)).body! }
      return { body: new Response(new Uint8Array(bytes)).body! }
    },
  }
  const report = await auditCaptures(
    db as unknown as ReturnType<typeof getDb>,
    store,
    true,
  )
  expect(report.dimensionsUpdated).toBe(2)
  expect(report.items.map((i) => i.itemId).sort()).toEqual(
    [ids[1], ids[2], ids[4]].sort(),
  )
  expect(report.items.find((i) => i.itemId === ids[1])?.pending).toBe(true)
  expect(report.items.find((i) => i.itemId === ids[2])?.reasons).toContain(
    'missing-or-invalid-image-file',
  )
  expect(
    (await db.select().from(schema.archivedAssets)).find(
      (a) => a.itemId === ids[0],
    ),
  ).toMatchObject({ width: 80, height: 120, byteSize: bytes.length })
  expect(await imageDimensions(bytes, 'image/png')).toEqual({
    width: 80,
    height: 120,
  })
  const before = await db.select().from(schema.archivedAssets)
  await expect(
    auditCaptures(
      db as unknown as ReturnType<typeof getDb>,
      {
        ...store,
        get: async () => {
          throw Error('storage offline')
        },
      },
      true,
    ),
  ).rejects.toThrow('storage offline')
  expect(await db.select().from(schema.archivedAssets)).toEqual(before)
})
it('keeps completed repeated-file slides and owner-hidden assets out of repair, but flags incomplete walks and missing videos', () => {
  const asset = {
    id: 'a',
    role: 'source-image',
    mimeType: 'image/png',
    originalUrl: 'https://a.cdninstagram.com/full.png',
    disabledAt: null,
    disabledReason: null,
  }
  const item = {
    contentType: 'image',
    originalUrl: 'https://www.instagram.com/p/A/',
    sourceMetadata: {
      carouselWalk: { reachedEnd: true },
      carouselSlideCount: 2,
    },
  }
  expect(captureCompleteness(item, [asset], new Set(['a']))).toEqual([])
  expect(
    captureCompleteness(
      {
        ...item,
        sourceMetadata: {
          carouselWalk: { reachedEnd: false },
          carouselSlideCount: 2,
        },
      },
      [asset],
      new Set(['a']),
    ),
  ).toEqual(['incomplete-carousel', 'missing-carousel-slides'])
  expect(
    captureCompleteness(
      { ...item, contentType: 'mixed' },
      [asset],
      new Set(['a']),
    ),
  ).toEqual(['video-recording-needed'])
  expect(
    captureCompleteness(
      item,
      [{ ...asset, disabledAt: new Date(), disabledReason: 'owner-disabled' }],
      new Set(),
    ),
  ).toEqual([])
})
