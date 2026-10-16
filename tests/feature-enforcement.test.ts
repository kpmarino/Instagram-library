import { beforeAll, afterAll, beforeEach, it, expect, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { eq } from 'drizzle-orm'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import {
  handleLibrary,
  hasOwnerSession,
} from '../src/services/auth/library-http.server'
import { handleMedia } from '../src/services/media/http.server'
import { captureQueueTick } from '../src/services/media/capture-worker.server'
import { saveWithPolicy } from '../src/services/ingestion/save-with-policy.server'
import { handleIngestion } from '../src/services/ingestion/http.server'
import { catalogTick } from '../src/services/colors/catalog-import.server'
import { hashPassword } from '../src/services/auth/password.server'
import {
  parsePublicPost,
  type downloadPublicPost,
} from '../src/services/media/public-instagram.server'
const pg = new PGlite({ extensions: { vector } }),
  db = drizzle(pg, { schema }),
  database = db as unknown as ReturnType<typeof getDb>
const origin = 'http://127.0.0.1:3000',
  hash = hashPassword('feature-test-only')
let cookie = ''
const request = (body?: unknown, path = '') =>
  new Request(origin + '/api/library' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      origin,
      cookie,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
const handle = (req: Request) => handleLibrary(req, () => database, hash)
beforeAll(async () => {
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  const login = await handleLibrary(
    new Request(origin + '/api/library', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'login', password: 'feature-test-only' }),
    }),
    () => database,
    hash,
  )
  cookie = login.headers.get('set-cookie')!.split(';')[0]
}, 30000)
beforeEach(async () => {
  vi.unstubAllEnvs()
  await db.delete(schema.appSettings)
  await db.delete(schema.captureJobs)
  await db.delete(schema.captureQueue)
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await pg.close()
})
it('loads the library and media session checks without a password in local development, retaining origin checks', async () => {
  vi.stubEnv('NODE_ENV', 'development')
  const noCookie = new Request(origin + '/api/library?view=settings')
  expect(
    (await handleLibrary(noCookie, () => database, undefined)).status,
  ).toBe(200)
  expect(
    await hasOwnerSession(new Request(origin + '/api/media'), database),
  ).toBe(true)
  expect(
    (
      await handleLibrary(
        new Request(origin + '/api/library', {
          method: 'POST',
          headers: {
            origin: 'https://evil.example',
            'content-type': 'application/json',
          },
          body: '{}',
        }),
        () => database,
        undefined,
      )
    ).status,
  ).toBe(403)
  vi.stubEnv('LIBRARY_AUTH_REQUIRED', 'true')
  expect((await handleLibrary(noCookie, () => database, hash)).status).toBe(401)
  expect(
    await hasOwnerSession(new Request(origin + '/api/media'), database),
  ).toBe(false)
})
it('keeps production login required even when local-development bypass is explicitly requested', async () => {
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('LIBRARY_AUTH_REQUIRED', 'false')
  expect(
    (
      await handleLibrary(
        new Request(origin + '/api/library'),
        () => database,
        hash,
      )
    ).status,
  ).toBe(401)
  expect(
    await hasOwnerSession(new Request(origin + '/api/media'), database),
  ).toBe(false)
})
it('requires authentication to change global features and preserves unrelated settings', async () => {
  const unauthed = new Request(origin + '/api/library', {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({
      action: 'feature-flags-save',
      input: { capture: false },
    }),
  })
  expect((await handle(unauthed)).status).toBe(401)
  await db.insert(schema.appSettings).values({
    id: 1,
    ownerName: 'Preserved owner',
    preferences: { capturePauseMinutes: 45 },
  })
  expect(
    (
      await handle(
        request({ action: 'feature-flags-save', input: { capture: false } }),
      )
    ).status,
  ).toBe(200)
  const [settings] = await db.select().from(schema.appSettings)
  expect(settings).toMatchObject({
    ownerName: 'Preserved owner',
    preferences: { capturePauseMinutes: 45 },
    featureFlags: { capture: false },
  })
  expect(
    (
      await db
        .select()
        .from(schema.auditEvents)
        .where(eq(schema.auditEvents.kind, 'feature_flags_saved'))
    ).length,
  ).toBeGreaterThan(0)
  expect(
    (
      await handle(
        request({ action: 'queue-capture', input: { scope: 'all' } }),
      )
    ).status,
  ).toBe(403)
  expect((await handle(request(undefined, '?view=queue'))).status).toBe(200)
  expect(
    (
      await handle(
        request({
          action: 'feature-flags-save',
          input: { authRequired: false },
        }),
      )
    ).status,
  ).toBe(400)
})
it('enforces read-only mode across library writes, bearer ingestion, uploads and both workers, while allowing admin recovery', async () => {
  await db
    .insert(schema.appSettings)
    .values({ id: 1, featureFlags: { readOnly: true } })
  expect(
    (
      await handle(
        request({
          action: 'capture',
          input: { url: 'https://example.com/blocked' },
        }),
      )
    ).status,
  ).toBe(403)
  const ingestion = await handleIngestion(
    new Request(origin + '/api/v1/items', {
      method: 'POST',
      headers: {
        authorization: 'Bearer feature-token',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ url: 'https://example.com/blocked' }),
    }),
    (input) => saveWithPolicy(database, input),
    'feature-token',
  )
  expect(ingestion.status).toBe(403)
  const store = vi.fn()
  expect(
    (
      await handleMedia(
        new Request(origin + '/api/media', {
          method: 'POST',
          headers: { origin, cookie },
        }),
        database,
        store,
      )
    ).status,
  ).toBe(403)
  expect(await captureQueueTick(database, {} as never)).toBe('idle')
  expect(await catalogTick(database)).toBe('idle')
  expect(store).not.toHaveBeenCalled()
  expect(
    (
      await handle(
        request({ action: 'feature-flags-save', input: { readOnly: false } }),
      )
    ).status,
  ).toBe(200)
})
it('gates color and upload actions separately and hides capture traces when debugging is disabled', async () => {
  await db.insert(schema.appSettings).values({
    id: 1,
    featureFlags: { colors: false, uploads: false, debugTools: false },
  })
  expect((await handle(request(undefined, '?view=colors'))).status).toBe(403)
  expect(
    (await handle(request({ action: 'browser-pair', input: {} }))).status,
  ).toBe(403)
  const admin = await handle(request(undefined, '?view=admin'))
  expect(admin.status).toBe(200)
  expect((await admin.json()).captureTraces).toEqual([])
})

it('keeps normal capture outcomes but does not record detailed traces when debug tools are disabled', async () => {
  await db
    .insert(schema.appSettings)
    .values({ id: 1, featureFlags: { debugTools: false } })
  const [item] = await db
    .insert(schema.savedItems)
    .values({
      source: 'instagram',
      originalUrl: 'https://www.instagram.com/p/DEBUGFLAG/',
      canonicalUrl: 'https://www.instagram.com/p/DEBUGFLAG/',
    })
    .returning()
  const [job] = await db
    .insert(schema.captureJobs)
    .values({ scope: `item:${item.id}`, name: 'Debug flag test' })
    .returning()
  await db
    .insert(schema.captureJobItems)
    .values({ jobId: job.id, itemId: item.id, position: 0 })
  const download: typeof downloadPublicPost = async () => ({
    ...parsePublicPost(
      '<meta property="og:url" content="https://www.instagram.com/p/DEBUGFLAG/"><article><img src="https://scontent.cdninstagram.com/full.jpg"></article>',
      'https://www.instagram.com/p/DEBUGFLAG/',
    ),
    files: [
      {
        bytes: Buffer.from('ffd8ff000102030405060708090a0b', 'hex'),
        mime: 'image/jpeg',
        originalUrl: 'https://scontent.cdninstagram.com/full.jpg',
      },
    ],
    stopReason: undefined,
  })
  expect(
    await captureQueueTick(
      database,
      { bucket: 'test', put: vi.fn(), get: vi.fn(), remove: vi.fn() },
      download,
      new Date('2030-01-01'),
    ),
  ).toBe('captured')
  expect(
    await db
      .select()
      .from(schema.auditEvents)
      .where(eq(schema.auditEvents.kind, 'capture_debug')),
  ).toHaveLength(0)
  expect(
    (
      await db
        .select()
        .from(schema.captureJobItems)
        .where(eq(schema.captureJobItems.jobId, job.id))
    )[0].status,
  ).toBe('captured')
})
