import {
  readMetadataSettings,
  mutateMetadataSettings,
} from '../metadata/properties.server'
import { resolveFeatures } from '../../domain/settings/features'
import {
  assertFeaturePolicy,
  featureForAction,
  readFeaturePolicy,
  saveFeatureOverrides,
  FeatureDisabled,
} from '../settings/features.server'
import { itemSortInput } from '../../domain/items/sorting'
import { createBrowserPair } from '../media/browser-capture.server'
import { readCatalogResource } from '../colors/site-catalog.server'
import { mediaType } from '../../domain/media/files'
import { catalogMutation, catalogView } from '../colors/catalog-import.server'
import {
  audit,
  workspaceView,
  workspaceMutation,
} from '../workspace/workspace.server'
import {
  readCaptureQueue,
  mutateCaptureQueue,
} from '../library/capture-queue.server'
import { createHash, randomBytes } from 'node:crypto'
import { eq, gt, lt, and } from 'drizzle-orm'
import { z } from 'zod'
import { ownerSessions } from '../../db/schema'
import type { getDb } from '../../db/client.server'
import { verifyPassword } from './password.server'
import { saveItem } from '../ingestion/save-item'
import { listItems, editItem } from '../library/items.server'
import { bulkSave } from '../ingestion/bulk-save'
import { importLink } from '../ingestion/import-link.server'
import {
  readCaptureBrowserControl,
  openCaptureBrowserControl,
  changeCaptureBrowserMode,
  finishCaptureBrowserControl,
} from '../media/capture-profile-control.server'
import {
  createCollection,
  manageCollection,
  moveItem,
  collectionIdInput,
  LibraryInputError,
} from '../library/collections.server'
import { collections } from '../../db/schema'
import { parseBulkLinks } from '../../domain/items/bulk'

const COOKIE = 'library_session'
const SESSION_SECONDS = 7 * 24 * 60 * 60
const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex')
const cookieToken = (request: Request) =>
  request.headers
    .get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1) ?? ''
const sessionCookie = (request: Request, token: string, maxAge: number) =>
  `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`
function json(body: unknown, status = 200, cookie?: string) {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      ...(cookie ? { 'Set-Cookie': cookie } : {}),
    },
  })
}

export async function hasOwnerSession(
  request: Request,
  database: ReturnType<typeof getDb>,
) {
  if (!resolveFeatures(process.env, request.url).authRequired) return true
  const token = cookieToken(request)
  if (!/^[a-f0-9]{64}$/.test(token)) return false
  const [session] = await database
    .select()
    .from(ownerSessions)
    .where(
      and(
        eq(ownerSessions.tokenHash, digest(token)),
        gt(ownerSessions.expiresAt, new Date()),
      ),
    )
    .limit(1)
  return !!session
}

// Single-owner process-wide throttle. A shared limiter is required before multi-process deployment.
let loginWindow = { start: 0, attempts: 0 }
export async function handleLibrary(
  request: Request,
  db: () => ReturnType<typeof getDb>,
  passwordHash: string | undefined,
) {
  try {
    const runtime = resolveFeatures(process.env, request.url)
    if (!passwordHash && runtime.authRequired)
      return json(
        { error: 'Owner login is not configured. Run npm run auth:setup.' },
        503,
      )
    if (
      request.method !== 'GET' &&
      request.headers.get('origin') !== new URL(request.url).origin
    )
      return json({ error: 'Request origin rejected.' }, 403)
    let body: Record<string, unknown> = {}
    if (request.method !== 'GET') {
      if (!request.headers.get('content-type')?.startsWith('application/json'))
        return json({ error: 'Use JSON.' }, 415)
      const reader = request.body?.getReader()
      const chunks: Uint8Array[] = []
      let size = 0
      if (reader)
        while (true) {
          const part = await reader.read()
          if (part.done) break
          size += part.value.byteLength
          if (size > 32768) {
            await reader.cancel()
            return json({ error: 'Request is too large.' }, 413)
          }
          chunks.push(part.value)
        }
      try {
        body = JSON.parse(Buffer.concat(chunks).toString())
      } catch {
        return json({ error: 'Invalid JSON.' }, 400)
      }
      if (!body || typeof body !== 'object' || Array.isArray(body))
        return json({ error: 'Invalid request.' }, 400)
    }
    if (body.action === 'login') {
      if (!runtime.authRequired)
        return json({ authenticated: true, authRequired: false })
      const now = Date.now()
      if (now - loginWindow.start >= 60000)
        loginWindow = { start: now, attempts: 0 }
      if (++loginWindow.attempts > 10) {
        await audit(db(), 'login_throttled')
        return json({ error: 'Too many attempts. Try again in a minute.' }, 429)
      }
      if (
        typeof body.password !== 'string' ||
        body.password.length > 1024 ||
        !verifyPassword(body.password, passwordHash ?? '')
      ) {
        await audit(db(), 'login_failed')
        return json({ error: 'Incorrect password.' }, 401)
      }
      const token = randomBytes(32).toString('hex')
      const database = db()
      await database
        .delete(ownerSessions)
        .where(lt(ownerSessions.expiresAt, new Date()))
      await database.insert(ownerSessions).values({
        tokenHash: digest(token),
        expiresAt: new Date(now + SESSION_SECONDS * 1000),
      })
      await audit(database, 'login_success', digest(token))
      return json(
        { authenticated: true },
        200,
        sessionCookie(request, token, SESSION_SECONDS),
      )
    }
    const token = cookieToken(request)
    const database = db()
    if (!(await hasOwnerSession(request, database))) {
      if (body.action === 'ai-analyze') await audit(database, 'ai_unauthorized')
      return json({ error: 'Sign in to continue.' }, 401)
    }
    const featurePolicy = await readFeaturePolicy(database, request.url)
    if (body.action === 'feature-flags-save')
      return json({
        featurePolicy: await saveFeatureOverrides(
          database,
          body.input,
          runtime.authRequired ? digest(token) : 'local-development',
          request.url,
        ),
      })
    if (typeof body.action === 'string') {
      const feature = featureForAction(body.action)
      if (feature) assertFeaturePolicy(featurePolicy, feature)
      if (['site-swatch-image', 'swatch-image'].includes(body.action))
        assertFeaturePolicy(featurePolicy, 'colors')
      if (
        body.action === 'catalog-import-control' &&
        (body.input as { kind?: string } | undefined)?.kind === 'resume'
      )
        assertFeaturePolicy(featurePolicy, 'colors')
    }
    if (
      [
        'collection-settings-save',
        'collection-type-save',
        'metadata-default-save',
        'metadata-property-save',
        'metadata-property-inherit',
      ].includes(body.action as string)
    )
      return json(
        await mutateMetadataSettings(
          database,
          body.action as string,
          body.input,
          runtime.authRequired ? digest(token) : 'local-development',
        ),
      )
    if (body.action === 'capture-browser-open') {
      assertFeaturePolicy(featurePolicy, 'capture')
      return json(
        await openCaptureBrowserControl(request.url, () =>
          mutateCaptureQueue(database, 'queue-pause', {}),
        ),
      )
    }
    if (body.action === 'capture-browser-finish')
      return json(await finishCaptureBrowserControl(request.url))
    if (body.action === 'capture-browser-mode') {
      assertFeaturePolicy(featurePolicy, 'capture')
      const { enabled } = z
        .object({ enabled: z.boolean() })
        .strict()
        .parse(body.input)
      return json(await changeCaptureBrowserMode(request.url, enabled))
    }
    if (request.method === 'GET') {
      const url = new URL(request.url)
      const view = url.searchParams.get('view')
      if (view === 'capture-browser')
        return json(await readCaptureBrowserControl(request.url))
      if (view === 'metadata-settings')
        return json(
          await readMetadataSettings(
            database,
            z.uuid().nullable().parse(url.searchParams.get('collectionId')),
            z.uuid().nullable().parse(url.searchParams.get('collectionTypeId')),
          ),
        )
      if (view === 'features') return json({ featurePolicy })
      if (
        view &&
        ['colors', 'analyses', 'catalog-image', 'catalog-imports'].includes(
          view,
        )
      )
        assertFeaturePolicy(featurePolicy, 'colors', false)
      if (
        view &&
        ['colors', 'settings', 'admin', 'trash', 'analyses'].includes(view)
      )
        return json(await workspaceView(database, view, request.url))
      if (view === 'catalog-image') {
        const source = z.string().max(2000).parse(url.searchParams.get('url'))
        const resource = await readCatalogResource(source, 10 * 1024 * 1024)
        const mime = mediaType(resource.bytes)
        if (!mime.startsWith('image/'))
          throw new LibraryInputError('Choose a supported product image.')
        return new Response(Uint8Array.from(resource.bytes).buffer, {
          headers: {
            'Content-Type': mime,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      }
      if (view === 'catalog-imports') return json(await catalogView(database))
      if (url.searchParams.get('view') === 'queue')
        return json(await readCaptureQueue(database))
      const query = z
        .string()
        .max(200)
        .parse(url.searchParams.get('q') ?? '')
      const page = z.coerce
        .number()
        .int()
        .min(0)
        .max(10000)
        .parse(url.searchParams.get('page') ?? 0)
      const collection = z
        .union([z.literal('all'), z.literal('unfiled'), z.uuid()])
        .parse(url.searchParams.get('collection') ?? 'all')
      const hashtag = z
        .string()
        .max(200)
        .parse(url.searchParams.get('hashtag') ?? '')
      await audit(database, 'library_view', digest(token))
      return json(
        await listItems(
          database,
          query,
          page,
          collection,
          hashtag,
          z
            .enum(['all', 'favorites', 'done', 'used'])
            .parse(url.searchParams.get('filter') ?? 'all'),
          url.searchParams.get('select') === 'all',
          z
            .enum(['exact', 'similar'])
            .parse(url.searchParams.get('hashtagMode') ?? 'exact'),
          itemSortInput.parse(url.searchParams.get('sort') ?? 'saved-desc'),
          undefined,
          z
            .enum(['all', 'video', 'non-video', 'unknown'])
            .parse(url.searchParams.get('mediaType') ?? 'all'),
          z
            .enum(['all', 'incomplete', 'missing-video'])
            .parse(url.searchParams.get('archiveFilter') ?? 'all'),
          {
            groupBy: url.searchParams.get('groupBy') ?? 'none',
            dateFrom: url.searchParams.get('dateFrom') ?? '',
            dateTo: url.searchParams.get('dateTo') ?? '',
          },
        ),
      )
    }
    if (
      typeof body.action === 'string' &&
      ['catalog-import-start', 'catalog-import-control'].includes(body.action)
    )
      return json(
        await catalogMutation(database, body.action, body.input, digest(token)),
      )
    if (body.action === 'items-read') {
      const { ids } = z
        .object({ ids: z.array(z.uuid()).min(1).max(250) })
        .strict()
        .parse(body.input)
      return json(
        await listItems(
          database,
          '',
          0,
          'all',
          '',
          'all',
          false,
          'exact',
          'saved-desc',
          ids,
        ),
      )
    }
    if (body.action === 'browser-pair')
      return json(
        await createBrowserPair(
          database,
          body.input,
          digest(token),
          new URL(request.url).origin,
        ),
      )
    if (body.action === 'ai-analyze') {
      const input = z
        .object({
          prompt: z.string().min(1).max(4000),
          assetId: z.uuid(),
          task: z.enum(['colors', 'alt-text']),
          conversationId: z.uuid().optional(),
        })
        .strict()
        .parse(body.input)
      await audit(
        database,
        'ai_request_denied',
        digest(token),
        'No configured provider adapter',
      )
      return json(
        {
          error: 'AI provider is not configured. No external request was made.',
        },
        503,
      )
    }
    if (
      typeof body.action === 'string' &&
      [
        'site-product-gallery',
        'site-catalog-preview',
        'site-swatch-image',
        'color-set-save',
        'color-set-update',
        'color-set-delete',
        'swatches-edit',
        'swatches-trash-list',
        'color-analysis-save',
        'items-bulk',
        'collection-favorite',
        'swatches-import',
        'swatch-image',
        'settings-save',
        'asset-edit',
      ].includes(body.action)
    )
      return json(
        await workspaceMutation(
          database,
          body.action,
          body.input,
          digest(token),
        ),
      )

    if (typeof body.action === 'string' && body.action.startsWith('queue-'))
      return json({
        saved: true,
        ...(await mutateCaptureQueue(database, body.action, body.input)),
      })
    if (body.action === 'logout') {
      await audit(database, 'logout', digest(token))
      await database
        .delete(ownerSessions)
        .where(eq(ownerSessions.tokenHash, digest(token)))
      return json({ authenticated: false }, 200, sessionCookie(request, '', 0))
    }
    if (body.action === 'capture') {
      const result = await saveItem(database, body.input)
      return json({ created: result.created }, result.created ? 201 : 200)
    }
    if (body.action === 'manage-collection') {
      await manageCollection(database, body.action, body.input)
      return json({ saved: true })
    }
    if (body.action === 'create-collection')
      return json(
        { collection: await createCollection(database, body.input) },
        201,
      )
    if (body.action === 'move-item') {
      await moveItem(database, body.input)
      return json({ saved: true })
    }
    if (body.action === 'bulk-capture') {
      const collectionId = collectionIdInput.parse(body.collectionId ?? null)
      if (collectionId) {
        const [target] = await database
          .select()
          .from(collections)
          .where(eq(collections.id, collectionId))
          .limit(1)
        if (!target) throw new LibraryInputError('Collection no longer exists.')
      }
      try {
        parseBulkLinks(body.text)
      } catch {
        return json(
          {
            error:
              'Paste 1–100 links, one per line, using no more than 20,000 characters.',
          },
          400,
        )
      }
      return json(
        await bulkSave(body.text, (input) =>
          importLink(database, input, collectionId),
        ),
      )
    }
    if (body.action === 'edit') {
      const item = await editItem(database, body.input)
      return item
        ? json({ saved: true })
        : json({ error: 'Link no longer exists.' }, 404)
    }
    return json({ error: 'Unknown action.' }, 400)
  } catch (error) {
    if (error instanceof FeatureDisabled)
      return json({ error: error.message }, 403)
    if (error instanceof LibraryInputError)
      return json({ error: error.message }, 400)
    if (error instanceof z.ZodError)
      return json({ error: error.issues[0]?.message ?? 'Invalid input.' }, 400)
    console.error('Library request failed')
    return json({ error: 'Unable to access the library. Try again.' }, 500)
  }
}
