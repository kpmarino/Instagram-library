import { imageDimensions } from '../media/image-dimensions.server'
import { readFeaturePolicy } from '../settings/features.server'
import { preferencesInput } from '../../domain/settings/preferences'
import { delaySeconds } from '../../domain/settings/pacing'
import { createHash } from 'node:crypto'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import sharp from 'sharp'
import type { getDb } from '../../db/client.server'
import {
  appSettings,
  catalogImports,
  catalogImportTasks,
  colorSets,
  colorSwatches,
  colorSetSwatches,
  savedItems,
  archivedAssets,
  auditEvents,
} from '../../db/schema'
import {
  catalogOptions,
  type CatalogTaskPayload,
} from '../../domain/colors/catalog-import'
import { extractPalette } from '../../domain/colors/color'
import { mediaType } from '../../domain/media/files'
import { mediaStore, type MediaStore } from '../media/storage.server'
import { LibraryInputError } from '../library/collections.server'
import {
  publicCatalogUrl,
  readCatalogResource,
  parseSiteCatalog,
  colorCollectionGroups,
  parseProductGallery,
} from './site-catalog.server'
type DB = ReturnType<typeof getDb>
class Paused extends Error {}
class Skipped extends Error {}
async function ensureSet(
  db: DB,
  name: string,
  brand: string,
  sourceUrl: string,
) {
  const [existing] = await db
    .select()
    .from(colorSets)
    .where(
      and(
        eq(colorSets.brand, brand),
        sql`lower(${colorSets.name})=lower(${name})`,
      ),
    )
    .limit(1)
  if (existing?.deletedAt)
    throw new LibraryInputError(
      `Color set ${name} was removed; restore it explicitly before importing.`,
    )
  if (existing) return existing.id
  await db
    .insert(colorSets)
    .values({ name, brand, sourceUrl })
    .onConflictDoNothing()
  const [set] = await db
    .select()
    .from(colorSets)
    .where(eq(colorSets.name, name))
  if (set.brand !== brand)
    throw new LibraryInputError(
      `Color set ${name} belongs to another brand; choose another name.`,
    )
  return set.id
}
export async function catalogMutation(
  db: DB,
  action: string,
  raw: unknown,
  actor: string,
) {
  if (action === 'catalog-import-start') {
    const input = z
      .object({
        name: z.string().trim().min(1).max(100),
        brand: z.string().trim().min(1).max(100),
        url: z.url().max(2000),
        options: catalogOptions.default({
          pacingEnabled: true,
          imageSource: 'listing',
          imageIndices: [1],
          allCollections: true,
          overrides: [],
        }),
      })
      .strict()
      .parse(raw)
    const rootUrl = publicCatalogUrl(input.url).href
    for (const override of input.options.overrides)
      if (
        publicCatalogUrl(override.productUrl).origin !== new URL(rootUrl).origin
      )
        throw new LibraryInputError(
          'Custom product images must belong to the catalog source.',
        )
    return db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(741930)`)
      const [existing] = await tx
        .select()
        .from(catalogImports)
        .where(
          and(
            eq(catalogImports.rootUrl, rootUrl),
            inArray(catalogImports.status, ['queued', 'running', 'paused']),
          ),
        )
      if (existing)
        throw new LibraryInputError(
          'This catalog already has an active or paused import.',
        )
      const setId = await ensureSet(
        tx as unknown as DB,
        input.name,
        input.brand,
        rootUrl,
      )
      const [run] = await tx
        .insert(catalogImports)
        .values({
          name: input.name,
          brand: input.brand,
          rootUrl,
          options: input.options,
          actor,
        })
        .returning()
      await tx.insert(catalogImportTasks).values({
        importId: run.id,
        setId,
        kind: 'page',
        url: rootUrl,
        payload: { name: input.name, setId },
      })
      await tx
        .insert(auditEvents)
        .values({ kind: 'catalog_import_started', actor, detail: input.brand })
      return { id: run.id }
    })
  }
  const input = z
    .object({ id: z.uuid(), kind: z.enum(['pause', 'resume', 'cancel']) })
    .strict()
    .parse(raw)
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(741930)`)
    const [run] = await tx
      .select()
      .from(catalogImports)
      .where(eq(catalogImports.id, input.id))
      .for('update')
    if (!run || ['complete', 'cancelled'].includes(run.status))
      throw new LibraryInputError('This import is no longer active.')
    if (input.kind === 'resume')
      await tx
        .update(catalogImportTasks)
        .set({ status: 'pending', error: null })
        .where(
          and(
            eq(catalogImportTasks.importId, run.id),
            eq(catalogImportTasks.status, 'failed'),
          ),
        )
    await tx
      .update(catalogImports)
      .set({
        status:
          input.kind === 'resume'
            ? 'queued'
            : input.kind === 'cancel'
              ? 'cancelled'
              : 'paused',
        error: null,
        updatedAt: new Date(),
      })
      .where(eq(catalogImports.id, run.id))
    return { saved: true }
  })
}
export async function catalogView(db: DB) {
  const runs = await db
    .select({
      id: catalogImports.id,
      name: catalogImports.name,
      brand: catalogImports.brand,
      status: catalogImports.status,
      error: catalogImports.error,
      options: catalogImports.options,
      rootUrl: catalogImports.rootUrl,
      createdAt: catalogImports.createdAt,
    })
    .from(catalogImports)
    .orderBy(sql`${catalogImports.createdAt} desc`)
    .limit(20)
  const tasks = runs.length
    ? await db
        .select({
          run: catalogImportTasks.importId,
          kind: catalogImportTasks.kind,
          status: catalogImportTasks.status,
          error: catalogImportTasks.error,
          payload: catalogImportTasks.payload,
        })
        .from(catalogImportTasks)
        .where(
          inArray(
            catalogImportTasks.importId,
            runs.map((x) => x.id),
          ),
        )
    : []
  return {
    imports: runs.map((run) => ({
      ...run,
      issues: tasks
        .filter(
          (t) =>
            t.run === run.id &&
            t.error &&
            ['skipped', 'failed'].includes(t.status),
        )
        .slice(0, 100)
        .map((t) => ({ name: t.payload.name, error: t.error })),
      progress: {
        pages: tasks.filter(
          (t) =>
            t.run === run.id && t.kind === 'page' && t.status === 'complete',
        ).length,
        products: tasks.filter(
          (t) =>
            t.run === run.id && t.kind === 'product' && t.status === 'complete',
        ).length,
        pending: tasks.filter(
          (t) => t.run === run.id && ['pending', 'running'].includes(t.status),
        ).length,
        skipped: tasks.filter((t) => t.run === run.id && t.status === 'skipped')
          .length,
      },
    })),
  }
}
export async function paletteFromSwatch(bytes: Uint8Array) {
  const image = sharp(bytes, {
    limitInputPixels: 16777216,
    animated: false,
  }).rotate()
  const metadata = await image.metadata()
  if (!metadata.width || !metadata.height)
    throw new Skipped('Image dimensions unavailable.')
  // Resize first: orientation and oversized frames are handled before the center crop.
  const resized = await image
    .resize(256, 256, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer()
  const center = await sharp(resized, {
    raw: { width: 256, height: 256, channels: 4 },
  })
    .extract({ left: 64, top: 64, width: 128, height: 128 })
    .raw()
    .toBuffer()
  const palette = extractPalette(new Uint8ClampedArray(center))
  if (!palette.length)
    throw new Skipped('No visible pixels in the swatch region.')
  return palette[0].hex
}
export type CatalogDeps = {
  read?: typeof readCatalogResource
  store?: MediaStore
  pauseMs?: number
}
export async function catalogTick(db: DB, deps: CatalogDeps = {}) {
  const { flags } = await readFeaturePolicy(db)
  if (flags.readOnly || !flags.colors) return 'idle'
  const claimed = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(741930)`)
    const [busy] = await tx
      .select()
      .from(catalogImportTasks)
      .where(eq(catalogImportTasks.status, 'running'))
      .limit(1)
    if (busy) return null
    const [run] = await tx
      .select()
      .from(catalogImports)
      .where(inArray(catalogImports.status, ['queued', 'running']))
      .orderBy(asc(catalogImports.createdAt))
      .limit(1)
      .for('update')
    if (!run) return null
    const [task] = await tx
      .select()
      .from(catalogImportTasks)
      .where(
        and(
          eq(catalogImportTasks.importId, run.id),
          eq(catalogImportTasks.status, 'pending'),
        ),
      )
      .orderBy(
        sql`case when kind='page' then 0 else 1 end`,
        asc(catalogImportTasks.createdAt),
      )
      .limit(1)
      .for('update')
    if (!task) {
      await tx
        .update(catalogImports)
        .set({ status: 'complete', updatedAt: new Date() })
        .where(eq(catalogImports.id, run.id))
      return null
    }
    await tx
      .update(catalogImports)
      .set({ status: 'running', updatedAt: new Date() })
      .where(eq(catalogImports.id, run.id))
    await tx
      .update(catalogImportTasks)
      .set({ status: 'running' })
      .where(eq(catalogImportTasks.id, task.id))
    return { run, task }
  })
  if (!claimed) return 'idle'
  const { run, task } = claimed
  const origin = new URL(run.rootUrl).origin
  const network = async (url: string, limit?: number) => {
    const [active] = await db
      .select({ status: catalogImports.status })
      .from(catalogImports)
      .where(eq(catalogImports.id, run.id))
    if (active?.status !== 'running') throw new Paused()
    const [settings] = await db.select().from(appSettings)
    const pauseMs = !catalogOptions.parse(run.options).pacingEnabled
      ? 0
      : (deps.pauseMs ??
        delaySeconds(
          preferencesInput.parse(settings?.preferences ?? {}).swatchDelay,
        ) * 1000)
    if (pauseMs > 0)
      await new Promise((resolve) => setTimeout(resolve, pauseMs))
    const [current] = await db
      .select({ status: catalogImports.status })
      .from(catalogImports)
      .where(eq(catalogImports.id, run.id))
    if (current?.status !== 'running') throw new Paused()
    return (deps.read ?? readCatalogResource)(url, limit)
  }
  const enqueue = async (
    kind: 'page' | 'product',
    url: string,
    setId: string,
    payload: CatalogTaskPayload,
  ) => {
    if (new URL(url).origin !== origin)
      throw new Skipped('A catalog link changed origin.')
    const [count] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(catalogImportTasks)
      .where(eq(catalogImportTasks.importId, run.id))
    if (count.count >= 20000)
      throw new Error('Catalog task limit reached; review before continuing.')
    await db
      .insert(catalogImportTasks)
      .values({ importId: run.id, kind, url, setId, payload })
      .onConflictDoNothing()
  }
  try {
    if (task.kind === 'page') {
      const resource = await network(task.url)
      if (
        resource.mime !== 'text/html' ||
        new URL(resource.url).origin !== origin
      )
        throw new Error(
          'Catalog page redirected outside its source or is not HTML.',
        )
      const page = parseSiteCatalog(
        resource.bytes.toString('utf8'),
        resource.url,
      )
      if (
        !page.swatches.length &&
        !colorCollectionGroups(page.groups, run.brand).length &&
        !page.nextUrl
      )
        throw new Skipped(
          'No supported product cards or color collections found on this page.',
        )
      if (page.swatches.length >= 100)
        throw new Error('Page candidate limit reached; this page needs review.')
      for (const swatch of page.swatches.filter(
        (x) => new URL(x.productUrl).origin === origin,
      ))
        await enqueue('product', swatch.productUrl, task.setId, {
          setId: task.setId,
          name: swatch.name,
          productUrl: swatch.productUrl,
          images: swatch.images ?? (swatch.imageUrl ? [swatch.imageUrl] : []),
          color: swatch.color,
        })
      if (page.nextUrl)
        await enqueue('page', page.nextUrl, task.setId, task.payload)
      if (!run.discovered || task.payload.discoverCollections) {
        if (
          run.options.allCollections &&
          page.collectionIndexUrl &&
          page.collectionIndexUrl !== task.url
        )
          await enqueue('page', page.collectionIndexUrl, task.setId, {
            ...task.payload,
            discoverCollections: true,
          })
        if (run.options.allCollections)
          for (const group of colorCollectionGroups(page.groups, run.brand)) {
            const setId = await ensureSet(db, group.name, run.brand, group.url)
            await enqueue('page', group.url, setId, { setId, name: group.name })
          }
        await db
          .update(catalogImports)
          .set({ discovered: true })
          .where(eq(catalogImports.id, run.id))
      }
    } else {
      let urls = task.payload.images ?? []
      const override = run.options.overrides.find(
        (x) =>
          new URL(x.productUrl).origin + new URL(x.productUrl).pathname ===
          new URL(task.payload.productUrl!).origin +
            new URL(task.payload.productUrl!).pathname,
      )
      const indices = override?.imageIndices ?? run.options.imageIndices
      const imageSource = override ? 'detail' : run.options.imageSource
      if (imageSource === 'detail') {
        const resource = await network(
          override?.productUrl ?? task.payload.productUrl!,
        )
        if (
          resource.mime !== 'text/html' ||
          new URL(resource.url).origin !== origin
        )
          throw new Error(
            'Product detail source changed origin or is not HTML.',
          )
        urls = parseProductGallery(
          resource.bytes.toString('utf8'),
          resource.url,
        ).images.map((x) => x.url)
      }
      const selected = indices.map((index) => urls[index - 1])
      if (selected.some((x) => !x))
        throw new Skipped(
          `Requested image position unavailable: ${indices.join(', ')}.`,
        )
      const productUrl = task.payload.productUrl!
      const [old] = await db
        .select()
        .from(colorSwatches)
        .where(
          and(
            eq(colorSwatches.brand, run.brand),
            eq(colorSwatches.productUrl, productUrl),
          ),
        )
        .limit(1)
      const canonicalUrl = `https://local.invalid/products/${createHash('sha256').update(productUrl).digest('hex')}`
      if (!old?.imageItemId)
        await db
          .insert(savedItems)
          .values({
            canonicalUrl,
            originalUrl: canonicalUrl,
            source: 'local',
            title: task.payload.name,
            sourceMetadata: { productUrl },
          })
          .onConflictDoNothing()
      const itemId =
        old?.imageItemId ??
        (
          await db
            .select()
            .from(savedItems)
            .where(eq(savedItems.canonicalUrl, canonicalUrl))
        )[0].id
      let color = task.payload.color ?? null
      const store = deps.store ?? mediaStore()
      for (let index = 0; index < selected.length; index++) {
        const url = selected[index]
        const [cached] = await db
          .select()
          .from(archivedAssets)
          .where(eq(archivedAssets.originalUrl, url))
          .limit(1)
        let bytes: Uint8Array
        if (cached) {
          const data = await store.get(cached.bucket, cached.objectKey)
          bytes = new Uint8Array(await new Response(data.body).arrayBuffer())
        } else bytes = (await network(url, 10 * 1024 * 1024)).bytes
        const mime = mediaType(bytes)
        if (!mime.startsWith('image/'))
          throw new Skipped('Unsupported swatch image.')
        const hash = createHash('sha256').update(bytes).digest('hex'),
          key = cached?.objectKey ?? `${itemId}/${hash}`
        if (!cached) await store.put(key, bytes, mime)
        await db
          .insert(archivedAssets)
          .values({
            itemId,
            bucket: cached?.bucket ?? store.bucket,
            objectKey: key,
            role: 'original',
            originalUrl: url,
            mimeType: mime,
            sha256: hash,
            byteSize: bytes.length,
            ...(await imageDimensions(bytes, mime)),
          })
          .onConflictDoNothing()
        if (index === 0) color = await paletteFromSwatch(bytes)
      }
      if (!color) throw new Skipped('No color or image available.')
      await db
        .update(savedItems)
        .set({ archiveStatus: 'archived' })
        .where(eq(savedItems.id, itemId))
      // Shared images reuse their stored bytes. Existing product metadata/memberships survive.
      await db
        .insert(colorSwatches)
        .values({
          brand: run.brand,
          name: task.payload.name,
          hex: color,
          originalValue: color,
          productUrl,
          imageUrl: selected[0],
          imageItemId: itemId,
          colorSetId: task.setId,
          source: `catalog-${imageSource}-images:${indices.join(',')}`,
        })
        .onConflictDoNothing()
      const [swatch] = await db
        .select()
        .from(colorSwatches)
        .where(
          and(
            eq(colorSwatches.brand, run.brand),
            eq(colorSwatches.name, task.payload.name),
            eq(colorSwatches.hex, color),
          ),
        )
      await db
        .insert(colorSetSwatches)
        .values({ setId: task.setId, swatchId: swatch.id })
        .onConflictDoNothing()
    }
    await db
      .update(catalogImportTasks)
      .set({ status: 'complete', error: null })
      .where(eq(catalogImportTasks.id, task.id))
    return 'processed'
  } catch (error) {
    const paused = error instanceof Paused,
      skipped = error instanceof Skipped,
      message = (error as Error).message.slice(0, 1000)
    await db
      .update(catalogImportTasks)
      .set({
        status: paused ? 'pending' : skipped ? 'skipped' : 'failed',
        error: paused ? null : message,
      })
      .where(eq(catalogImportTasks.id, task.id))
    if (!paused && !skipped)
      await db
        .update(catalogImports)
        .set({ status: 'paused', error: message, updatedAt: new Date() })
        .where(
          and(
            eq(catalogImports.id, run.id),
            inArray(catalogImports.status, ['running', 'queued']),
          ),
        )
    return paused ? 'paused' : skipped ? 'skipped' : 'blocked'
  }
}
export async function recoverCatalogWorker(db: DB) {
  const interrupted = await db
    .update(catalogImportTasks)
    .set({ status: 'pending' })
    .where(eq(catalogImportTasks.status, 'running'))
    .returning({ id: catalogImportTasks.importId })
  if (interrupted.length)
    await db
      .update(catalogImports)
      .set({
        status: 'paused',
        error:
          'Worker restarted during a request. Review and resume to continue.',
      })
      .where(
        and(
          inArray(
            catalogImports.id,
            interrupted.map((x) => x.id),
          ),
          inArray(catalogImports.status, ['queued', 'running']),
        ),
      )
}
