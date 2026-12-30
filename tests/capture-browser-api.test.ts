import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { mkdtemp, rm, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import { handleLibrary } from '../src/services/auth/library-http.server'
import { hashPassword } from '../src/services/auth/password.server'
const pg = new PGlite({ extensions: { vector } }),
  db = drizzle(pg, { schema }),
  database = db as unknown as ReturnType<typeof getDb>
const origin = 'http://127.0.0.1:3000',
  hash = hashPassword('capture-setup-fixture')
let cookie = '',
  root = ''
function request(body?: unknown, auth = cookie, source = origin) {
  return new Request(
    origin + '/api/library' + (body ? '' : '?view=capture-browser'),
    {
      method: body ? 'POST' : 'GET',
      headers: {
        cookie: auth,
        ...(body ? { origin: source, 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    },
  )
}
const handle = (r: Request) => handleLibrary(r, () => database, hash)
beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'test')
  root = await mkdtemp(join(tmpdir(), 'capture-browser-api-'))
  vi.stubEnv('CAPTURE_BROWSER_STATE_DIR', root)
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  const login = await handle(
    request({ action: 'login', password: 'capture-setup-fixture' }, ''),
  )
  cookie = login.headers.get('set-cookie')!.split(';')[0]
}, 30000)
beforeEach(async () => {
  await db.delete(schema.appSettings)
})
afterAll(async () => {
  await pg.close()
  await rm(root, { recursive: true, force: true })
  vi.unstubAllEnvs()
})
it('requires the owner session and origin before browser-control actions', async () => {
  expect((await handle(request(undefined, ''))).status).toBe(401)
  expect(
    (await handle(request({ action: 'capture-browser-open' }, ''))).status,
  ).toBe(401)
  expect(
    (
      await handle(
        request(
          { action: 'capture-browser-open' },
          cookie,
          'https://evil.example',
        ),
      )
    ).status,
  ).toBe(403)
  expect(await readdir(root)).toEqual([])
  for (const action of ['capture-browser-finish', 'capture-browser-mode']) {
    expect((await handle(request({ action }, ''))).status).toBe(401)
    expect(
      (await handle(request({ action }, cookie, 'https://evil.example')))
        .status,
    ).toBe(403)
  }
  expect(
    (await handle(request({ action: 'capture-browser-finish' }))).status,
  ).toBe(400)
})
it('returns only non-secret local profile status and rejects caller-selected paths', async () => {
  const response = await handle(request())
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    saved: false,
    enabled: false,
    loginOpen: false,
    opening: false,
    launchFailed: false,
    canFinish: false,
  })
  expect(
    (
      await handle(
        request({
          action: 'capture-browser-mode',
          input: { enabled: false, path: '/tmp/not-allowed' },
        }),
      )
    ).status,
  ).toBe(400)
  expect(await readdir(root)).toEqual([])
})
it('enforces capture, editing and read-only controls before opening native Chrome', async () => {
  const cases: Record<string, boolean>[] = [
    { capture: false },
    { editing: false },
    { readOnly: true },
  ]
  for (const featureFlags of cases) {
    await db.delete(schema.appSettings)
    await db.insert(schema.appSettings).values({ id: 1, featureFlags })
    expect(
      (await handle(request({ action: 'capture-browser-open' }))).status,
    ).toBe(403)
  }
  expect(await readdir(root)).toEqual([])
})
it('rejects production access even for an authenticated loopback owner', async () => {
  vi.stubEnv('NODE_ENV', 'production')
  try {
    expect((await handle(request())).status).toBe(403)
  } finally {
    vi.stubEnv('NODE_ENV', 'test')
  }
})
