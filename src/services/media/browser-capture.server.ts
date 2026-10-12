import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, isNull, sql, lt } from 'drizzle-orm'
import { z } from 'zod'
import { browserCapturePairs, savedItems } from '../../db/schema'
import type { getDb } from '../../db/client.server'
import type { MediaStore } from './storage.server'
import { handleMedia } from './http.server'
import { instagramPostId } from './public-instagram.server'
import { LibraryInputError } from '../library/collections.server'
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export async function createBrowserPair(
  db: ReturnType<typeof getDb>,
  raw: unknown,
  actor: string,
  origin: string,
) {
  const { itemId, forceRefresh } = z
    .object({ itemId: z.uuid(), forceRefresh: z.boolean().default(false) })
    .strict()
    .parse(raw)
  const u = new URL(origin)
  if (
    u.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost'].includes(u.hostname)
  )
    throw new LibraryInputError(
      'The browser helper currently connects to a local library.',
    )
  const [item] = await db
    .select()
    .from(savedItems)
    .where(and(eq(savedItems.id, itemId), isNull(savedItems.deletedAt)))
  if (!item) throw new LibraryInputError('Saved post not found.')
  instagramPostId(item.originalUrl)
  const token = randomBytes(32).toString('hex'),
    expiresAt = new Date(Date.now() + 10 * 60000)
  await db.transaction(async (tx) => {
    // Serialize grant replacement for this saved post.
    await tx
      .select({ id: savedItems.id })
      .from(savedItems)
      .where(eq(savedItems.id, itemId))
      .for('update')
    await tx
      .delete(browserCapturePairs)
      .where(lt(browserCapturePairs.expiresAt, new Date()))
    await tx
      .delete(browserCapturePairs)
      .where(eq(browserCapturePairs.itemId, itemId))
    await tx
      .insert(browserCapturePairs)
      .values({ tokenHash: hash(token), itemId, actor, expiresAt })
  })
  return {
    pairing: JSON.stringify({
      endpoint: `${u.origin}/api/browser-capture`,
      token,
      postUrl: item.originalUrl,
      forceRefresh,
    }),
    expiresAt: expiresAt.toISOString(),
  }
}
export async function handleBrowserCapture(
  request: Request,
  db: ReturnType<typeof getDb>,
  store: () => MediaStore,
) {
  const origin = request.headers.get('origin') ?? '',
    local = new URL(request.url).origin
  const allowed =
    origin === local || /^chrome-extension:\/\/[a-p]{32}$/.test(origin)
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  }
  if (allowed)
    Object.assign(headers, {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Private-Network': 'true',
    })
  if (!allowed)
    return Response.json(
      { error: 'Capture origin rejected.' },
      { status: 403, headers },
    )
  if (request.method === 'OPTIONS')
    return new Response(null, { status: 204, headers })
  if (request.method !== 'POST')
    return Response.json(
      { error: 'Use a paired upload.' },
      { status: 405, headers },
    )
  const token = request.headers
    .get('authorization')
    ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
  if (!token)
    return Response.json(
      { error: 'Generate a fresh pairing code in the saved post.' },
      { status: 401, headers },
    )
  // Atomic consumption prevents reuse and simultaneous uploads; failed attempts need a new code.
  const [pair] = await db
    .update(browserCapturePairs)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(browserCapturePairs.tokenHash, hash(token)),
        isNull(browserCapturePairs.usedAt),
        gt(browserCapturePairs.expiresAt, new Date()),
      ),
    )
    .returning()
  if (!pair)
    return Response.json(
      { error: 'Pairing expired or already used. Generate a new code.' },
      { status: 401, headers },
    )
  const url = new URL('/api/media', request.url)
  url.searchParams.set('item', pair.itemId)
  const response = await handleMedia(
    new Request(url, {
      method: 'POST',
      headers: request.headers,
      body: request.body,
      duplex: 'half',
    } as RequestInit),
    db,
    store,
    pair.itemId,
  )
  for (const [key, value] of Object.entries(headers))
    response.headers.set(key, value)
  return response
}
