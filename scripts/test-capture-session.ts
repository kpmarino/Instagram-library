import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { chromium } from 'playwright'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import {
  captureProfileStatus,
  createCaptureBrowser,
  runCaptureLogin,
  setCaptureProfileEnabled,
} from '../src/services/media/capture-profile.server'
import {
  downloadRenderedPost,
  renderInstagramPost,
} from '../src/services/media/rendered-instagram.server'
import { downloadPostVideos } from '../src/services/media/video-download.server'
import { captureQueueTick } from '../src/services/media/capture-worker.server'
import { handleLibrary } from '../src/services/auth/library-http.server'
import { mutateCaptureQueue } from '../src/services/library/capture-queue.server'
const root = await mkdtemp(join(tmpdir(), 'capture-session-browser-'))
const original = {
  root: process.env.CAPTURE_BROWSER_STATE_DIR,
  environment: process.env.NODE_ENV,
}
process.env.CAPTURE_BROWSER_STATE_DIR = root
process.env.NODE_ENV = 'development'
const pg = new PGlite({ extensions: { vector } }),
  db = drizzle(pg, { schema }),
  database = db as unknown as ReturnType<typeof getDb>
const fixture = await readFile(
  new URL('../tests/fixtures/short-playback.webm', import.meta.url),
)
const url = 'https://www.instagram.com/reel/SESSIONTEST/'
const file = 'https://a.cdninstagram.com/fixture.webm'
const gate =
  '<main>This content is age-restricted based on your age or account settings. Log in to continue.</main>'
let sessions = 0
const session = async () => {
  const active = await createCaptureBrowser()
  sessions++
  await active.context.route('**/*', async (route) => {
    if (route.request().url() === url) {
      const authenticated = (route.request().headers().cookie || '').includes(
        'fixture_account=eligible',
      )
      return route.fulfill({
        contentType: 'text/html',
        body: `<meta property="og:url" content="${url}">${authenticated ? `<style>video{width:300px;height:300px}</style><main><video muted crossorigin="anonymous" src="${file}"></video></main><script type="application/json">${JSON.stringify({ code: 'SESSIONTEST', has_audio: true, video_versions: [{ url: file }] })}</script>` : gate}`,
      })
    }
    if (route.request().url() === file)
      return route.fulfill({
        contentType: 'video/webm',
        body: fixture,
        headers: { 'access-control-allow-origin': '*' },
      })
    throw Error('Unexpected fixture request')
  })
  return active
}
try {
  await assert.rejects(
    renderInstagramPost(url, AbortSignal.timeout(60000), undefined, {
      createSession: session,
    }),
    { category: 'restriction' },
  )
  await runCaptureLogin({
    headless: true,
    url: 'about:blank',
    onReady: async (context) => {
      await context.addCookies([
        {
          name: 'fixture_account',
          value: 'eligible',
          domain: '.instagram.com',
          path: '/',
          secure: true,
          httpOnly: true,
          expires: Date.now() / 1000 + 3600,
        },
      ])
      await assert.rejects(createCaptureBrowser(), {
        category: 'local-failure',
      })
      await context.close()
    },
  })
  assert.deepEqual(await captureProfileStatus(), {
    saved: true,
    enabled: true,
    loginOpen: false,
  })
  const persisted = await createCaptureBrowser()
  assert.equal(persisted.mode, 'dedicated')
  assert(
    (await persisted.context.cookies('https://www.instagram.com')).some(
      (c) => c.name === 'fixture_account',
    ),
  )
  await assert.rejects(runCaptureLogin({ headless: true, url: 'about:blank' }))
  assert(
    (await persisted.context.cookies('https://www.instagram.com')).some(
      (c) => c.name === 'fixture_account',
    ),
  )
  await persisted.close()
  // The actual file downloader uses the same account-bearing browser path.
  const direct = await downloadPostVideos(url, {
    createSession: session,
    fetcher: async (_input, options) => {
      assert.equal(options?.credentials, 'omit')
      return new Response(fixture, {
        headers: { 'content-type': 'video/webm' },
      })
    },
  })
  assert(direct.length > 0)
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  const origin = 'http://127.0.0.1:3000'
  const response = await handleLibrary(
    new Request(origin + '/api/library', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'bulk-capture', text: url }),
    }),
    () => database,
    undefined,
  )
  assert.equal(response.status, 200)
  assert.equal((await response.json()).results[0].capture, 'queued')
  const stored = new Map<string, Buffer>()
  const store = {
    bucket: 'session-fixture',
    put: async (key: string, bytes: Uint8Array) => {
      stored.set(key, Buffer.from(bytes))
    },
    get: async () => {
      throw Error('Unexpected retained-media lookup')
    },
    remove: async () => {},
  }
  const result = await captureQueueTick(
    database,
    store,
    (post, _fetcher, signal, trace) =>
      downloadRenderedPost(
        post,
        async () => {
          throw Error('No still-image fetch expected')
        },
        signal,
        trace,
        { createSession: session },
      ),
  )
  assert.equal(result, 'captured')
  const [asset] = await db.select().from(schema.archivedAssets)
  assert.equal(asset.role, 'recorded-playback')
  const bytes = stored.get(asset.objectKey)!
  assert(bytes.length > 1000)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.sha256)
  // Decode the newly recorded bytes with a clean browser, independent of the profile.
  const decoder = await chromium.launch({
    channel: process.env.CAPTURE_BROWSER_CHANNEL || 'chrome',
    headless: true,
    chromiumSandbox: true,
  })
  try {
    const page = await decoder.newPage()
    await page.setContent('<video muted></video>')
    const decoded = await page.evaluate(async (base64) => {
      const v = document.querySelector('video')!
      v.src = URL.createObjectURL(
        new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], {
          type: 'video/webm',
        }),
      )
      await v.play()
      return { width: v.videoWidth, height: v.videoHeight }
    }, bytes.toString('base64'))
    assert.deepEqual(decoded, { width: 160, height: 120 })
  } finally {
    await decoder.close()
  }
  // A profile that loses its session must retain restriction behavior, not fall back.
  const expired = await createCaptureBrowser()
  await expired.context.clearCookies()
  await expired.close()
  await assert.rejects(
    renderInstagramPost(url, AbortSignal.timeout(60000), undefined, {
      createSession: session,
    }),
    { category: 'restriction' },
  )
  const [saved] = await db.select().from(schema.savedItems)
  const later = new Date(Date.now() + 86400000)
  await mutateCaptureQueue(
    database,
    'queue-capture',
    { ids: [saved.id], refresh: true },
    later,
  )
  assert.equal(
    await captureQueueTick(
      database,
      store,
      (post, _fetcher, signal, trace) =>
        downloadRenderedPost(post, undefined, signal, trace, {
          createSession: session,
        }),
      later,
    ),
    'blocked',
  )
  assert.equal(
    (await db.select().from(schema.captureQueue))[0].stopCategory,
    'restriction',
  )
  assert.equal((await db.select().from(schema.archivedAssets)).length, 1)
  await setCaptureProfileEnabled(false)
  const isolated = await createCaptureBrowser()
  assert.equal(isolated.mode, 'isolated')
  assert.equal((await isolated.context.cookies()).length, 0)
  await isolated.close()
  console.log(
    `${sessions} real-browser fixture sessions passed: sign-in persistence, setup exclusion, shared file/recording session, bulk → queue → recorded asset, independent decode, expired-access stop and signed-out isolation.`,
  )
} finally {
  await pg.close()
  if (original.root === undefined) delete process.env.CAPTURE_BROWSER_STATE_DIR
  else process.env.CAPTURE_BROWSER_STATE_DIR = original.root
  if (original.environment === undefined) delete process.env.NODE_ENV
  else process.env.NODE_ENV = original.environment
  await rm(root, { recursive: true, force: true })
}
