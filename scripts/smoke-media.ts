import assert from 'node:assert/strict'
import { randomBytes, createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { getDb } from '../src/db/client.server'
import { savedItems, archivedAssets, ownerSessions } from '../src/db/schema'
import { handleMedia } from '../src/services/media/http.server'
import { mediaStore } from '../src/services/media/storage.server'
const db = getDb(),
  store = mediaStore()
const token = randomBytes(32).toString('hex'),
  tokenHash = createHash('sha256').update(token).digest('hex')
const origin = 'http://127.0.0.1:3000'
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1XkAAAAASUVORK5CYII=',
  'base64',
)
let itemId = '',
  key = ''
function request(upload = false) {
  const body = upload ? new FormData() : undefined
  if (body) {
    body.append('files', new Blob([png]), 'pixel.png')
    body.append('expectedCount', '1')
  }
  return new Request(`${origin}/api/media?item=${itemId}`, {
    method: upload ? 'POST' : 'GET',
    headers: { cookie: `library_session=${token}`, origin },
    body,
  })
}
try {
  await db
    .insert(ownerSessions)
    .values({ tokenHash, expiresAt: new Date(Date.now() + 60000) })
  const url = `https://example.org/media-smoke/${randomBytes(8).toString('hex')}`
  const [item] = await db
    .insert(savedItems)
    .values({
      originalUrl: url,
      canonicalUrl: url,
      source: 'generic',
      title: 'Temporary media smoke fixture',
    })
    .returning()
  itemId = item.id
  let start!: () => void, release!: () => void
  const started = new Promise<void>((resolve) => {
      start = resolve
    }),
    gate = new Promise<void>((resolve) => {
      release = resolve
    })
  const heldStore = {
    ...store,
    async put(k: string, bytes: Uint8Array, mime: string) {
      start()
      await gate
      await store.put(k, bytes, mime)
    },
  }
  const first = handleMedia(request(true), db, () => heldStore)
  await started
  const second = await handleMedia(request(true), db, () => store)
  assert.equal(second.status, 409)
  release()
  const response = await first
  assert.equal(response.status, 200)
  assert.equal((await response.json()).status, 'archived')
  const [asset] = await db
    .select()
    .from(archivedAssets)
    .where(eq(archivedAssets.itemId, itemId))
  key = asset.objectKey
  const get = new Request(`${origin}/api/media?asset=${asset.id}`, {
    headers: { cookie: `library_session=${token}` },
  })
  const stored = await handleMedia(get, db, () => store)
  assert.deepEqual(Buffer.from(await stored.arrayBuffer()), png)
  get.headers.set('range', 'bytes=0-7')
  const range = await handleMedia(get, db, () => store)
  assert.equal(range.status, 206)
  assert.equal(range.headers.get('content-range'), `bytes 0-7/${png.length}`)
  assert.equal((await range.arrayBuffer()).byteLength, 8)
  const anonymous = await fetch(
    `${process.env.MEDIA_S3_ENDPOINT}/${store.bucket}/${key}`,
  )
  assert.equal(anonymous.status, 403)
  const duplicate = await handleMedia(request(true), db, () => store)
  assert.equal((await duplicate.json()).duplicate, 1)
  console.log(
    'Media smoke passed: PostgreSQL capture lock, S3 bytes/checksum, private access, byte ranges and deduplication.',
  )
} finally {
  if (key) await store.remove(key)
  if (itemId) await db.delete(savedItems).where(eq(savedItems.id, itemId))
  await db.delete(ownerSessions).where(eq(ownerSessions.tokenHash, tokenHash))
}
process.exit(0)
