import {
  lockMetadata,
  validateMetadataChanges,
} from '../metadata/properties.server'
import { imageDimensions } from '../media/image-dimensions.server'
import { readFeaturePolicy } from '../settings/features.server'
import { readCaptureQueue } from '../library/capture-queue.server'
import { capturePauseInput } from '../../domain/settings/capture'
import {
  readCatalogResource,
  parseSiteCatalog,
  parseProductGallery,
} from '../colors/site-catalog.server'
import { createHash } from 'node:crypto'
import { mediaStore } from '../media/storage.server'
import { mediaType } from '../../domain/media/files'
import { relatedLinksInput } from '../../domain/items/related-links'
import {
  ne,
  and,
  eq,
  inArray,
  sql,
  desc,
  isNull,
  isNotNull,
  getTableColumns,
} from 'drizzle-orm'
import { z } from 'zod'
import type { getDb } from '../../db/client.server'
import {
  savedItems,
  collections,
  itemCollections,
  archivedAssets,
  colorSwatches,
  colorSets,
  colorSetSwatches,
  appSettings,
  auditEvents,
  aiRequests,
  captureJobItems,
  colorAnalyses,
  catalogImports,
} from '../../db/schema'
import { parseColor, hexColor, colorDistance } from '../../domain/colors/color'
import { preferencesInput } from '../../domain/settings/preferences'
import { LibraryInputError } from '../library/collections.server'
import { aiPolicyInput } from '../ai/gateway.server'
type DB = ReturnType<typeof getDb>
export async function audit(
  db: DB,
  kind: string,
  actor?: string,
  detail?: string,
) {
  await db.insert(auditEvents).values({ kind, actor, detail })
}
export async function workspaceView(db: DB, view: string, requestUrl?: string) {
  if (view === 'colors') {
    const memberships = await db.select().from(colorSetSwatches)
    const swatches = await db
      .select({
        ...getTableColumns(colorSwatches),
        previewAssetId: sql<
          string | null
        >`(select id from archived_assets where item_id=${colorSwatches.imageItemId} and mime_type like 'image/%' and disabled_at is null order by position,id limit 1)`,
      })
      .from(colorSwatches)
      .where(isNull(colorSwatches.deletedAt))
      .orderBy(colorSwatches.brand, colorSwatches.name)
      .limit(5000)
    const bySwatch = new Map<string, string[]>()
    for (const m of memberships)
      bySwatch.set(m.swatchId, [...(bySwatch.get(m.swatchId) ?? []), m.setId])
    return {
      sets: await db
        .select()
        .from(colorSets)
        .where(isNull(colorSets.deletedAt))
        .orderBy(desc(colorSets.pinned), colorSets.name),
      swatches: swatches.map((x) => ({
        ...x,
        setIds: bySwatch.get(x.id) ?? [],
      })),
    }
  }
  if (view === 'settings') {
    const [s] = await db.select().from(appSettings)
    return {
      ownerName: s?.ownerName ?? 'Owner',
      authenticated: true,
      role: 'owner',
      featurePolicy: await readFeaturePolicy(db, requestUrl),
      preferences: preferencesInput.parse(s?.preferences ?? {}),
      ai: aiPolicyInput.parse(s?.ai ?? {}),
      providerConfigured: false,
    }
  }
  if (view === 'admin') {
    const featurePolicy = await readFeaturePolicy(db, requestUrl)
    return {
      featurePolicy,
      captureQueue: await readCaptureQueue(db),
      captureTraces: featurePolicy.flags.debugTools
        ? await db
            .select()
            .from(auditEvents)
            .where(eq(auditEvents.kind, 'capture_debug'))
            .orderBy(desc(auditEvents.createdAt))
            .limit(50)
        : [],
      events: await db
        .select()
        .from(auditEvents)
        .where(ne(auditEvents.kind, 'capture_debug'))
        .orderBy(desc(auditEvents.createdAt))
        .limit(100),
      traffic: await db
        .select({ kind: auditEvents.kind, count: sql<number>`count(*)::int` })
        .from(auditEvents)
        .groupBy(auditEvents.kind),
      usage: await db
        .select({
          requests: sql<number>`count(*)::int`,
          inputTokens: sql<number>`coalesce(sum(input_tokens),0)::int`,
          outputTokens: sql<number>`coalesce(sum(output_tokens),0)::int`,
          cost: sql<number>`coalesce(sum(coalesce(actual_micro_usd,reserved_micro_usd)),0)::bigint`,
        })
        .from(aiRequests),
      requests: await db
        .select()
        .from(aiRequests)
        .orderBy(desc(aiRequests.createdAt))
        .limit(100),
    }
  }
  if (view === 'analyses')
    return {
      analyses: await db
        .select()
        .from(colorAnalyses)
        .orderBy(desc(colorAnalyses.createdAt))
        .limit(100),
    }
  if (view === 'trash')
    return {
      items: await db
        .select({
          id: savedItems.id,
          title: savedItems.title,
          canonicalUrl: savedItems.canonicalUrl,
        })
        .from(savedItems)
        .where(isNotNull(savedItems.deletedAt))
        .orderBy(desc(savedItems.deletedAt))
        .limit(500),
    }
  throw new LibraryInputError('Unknown workspace view.')
}
const ids = z
  .array(z.uuid())
  .min(1)
  .max(500)
  .transform((xs) => [...new Set(xs)])
export function normalizeTags(raw: string) {
  const result = [
    ...new Set(
      raw
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((x) => x.replace(/^#/, '').toLowerCase()),
    ),
  ]
  if (
    result.length > 100 ||
    result.some(
      (x) =>
        !/[\p{L}\p{N}_]/u.test(x) ||
        !/^[\p{L}\p{N}_]+$/u.test(x) ||
        x.length > 80,
    )
  )
    throw new LibraryInputError(
      'Use up to 100 hashtags, with letters, digits and underscores.',
    )
  return result
}
export async function workspaceMutation(
  db: DB,
  action: string,
  raw: unknown,
  actor: string,
) {
  if (action === 'settings-save') {
    const input = z
      .object({
        capturePauseMinutes: capturePauseInput.optional(),
        ownerName: z.string().trim().min(1).max(80).optional(),
        preferences: preferencesInput.optional(),
        ai: aiPolicyInput.optional(),
      })
      .strict()
      .parse(raw)
    if (
      !input.preferences &&
      !input.ai &&
      !input.ownerName &&
      input.capturePauseMinutes === undefined
    )
      throw new LibraryInputError('Choose settings to update.')
    if (input.ai?.enabled)
      throw new LibraryInputError(
        'Configure and verify a server-side provider adapter before enabling external AI.',
      )
    const { capturePauseMinutes, ...fields } = input
    const preferences =
      capturePauseMinutes === undefined
        ? fields.preferences
        : { ...fields.preferences, capturePauseMinutes }
    const patch = { ...fields, ...(preferences ? { preferences } : {}) }
    await db
      .insert(appSettings)
      .values({ id: 1, ...patch })
      .onConflictDoUpdate({
        target: appSettings.id,
        set: {
          ...patch,
          ...(capturePauseMinutes === undefined || fields.preferences
            ? {}
            : {
                preferences: sql`coalesce(${appSettings.preferences}, '{}'::jsonb) || ${JSON.stringify({ capturePauseMinutes })}::jsonb`,
              }),
        },
      })
    await audit(db, 'settings_updated', actor)
    return { saved: true }
  }
  if (action === 'collection-favorite') {
    const x = z
      .object({ id: z.uuid(), favorite: z.boolean() })
      .strict()
      .parse(raw)
    const changed = await db
      .update(collections)
      .set({ favorite: x.favorite })
      .where(eq(collections.id, x.id))
      .returning({ id: collections.id })
    if (!changed.length) throw new LibraryInputError('Collection not found.')
    return { saved: true }
  }
  if (action === 'asset-edit') {
    const x = z
      .object({
        id: z.uuid(),
        altText: z.string().max(2000).optional(),
        workflow: z.enum(['new', 'done', 'used']).optional(),
        disabled: z.boolean().optional(),
        visibility: z.enum(['active', 'hidden', 'archived']).optional(),
      })
      .strict()
      .parse(raw)
    if (x.disabled !== undefined && x.visibility !== undefined)
      throw new LibraryInputError('Choose one capture visibility state.')
    const { id, disabled, visibility, ...fields } = x
    const state =
      visibility ??
      (disabled === undefined ? undefined : disabled ? 'hidden' : 'active')
    const patch = {
      ...fields,
      ...(state === undefined
        ? {}
        : {
            disabledAt: state === 'active' ? null : new Date(),
            disabledReason:
              state === 'active'
                ? 'owner-restored'
                : state === 'archived'
                  ? 'owner-archived'
                  : 'owner-disabled',
          }),
    }
    if (!Object.keys(patch).length)
      throw new LibraryInputError('Choose image details to update.')
    const changed = await db
      .update(archivedAssets)
      .set(patch)
      .where(eq(archivedAssets.id, id))
      .returning({ id: archivedAssets.id })
    if (!changed.length)
      throw new LibraryInputError('Archived image not found.')
    return { saved: true }
  }
  if (action === 'color-analysis-save') {
    const input = z
      .object({
        assetId: z.uuid(),
        region: z
          .object({
            x: z.number().min(0).max(100),
            y: z.number().min(0).max(100),
            w: z.number().positive().max(100),
            h: z.number().positive().max(100),
          })
          .strict()
          .refine((r) => r.x + r.w <= 100 && r.y + r.h <= 100),
        palette: z
          .array(
            z
              .object({
                hex: z.string().regex(/^#[A-F0-9]{6}$/),
                share: z.number().positive().max(1),
              })
              .strict(),
          )
          .min(1)
          .max(8)
          .refine(
            (p) => Math.abs(p.reduce((s, x) => s + x.share, 0) - 1) < 0.01,
          ),
      })
      .strict()
      .parse(raw)
    const [asset] = await db
      .select({ mime: archivedAssets.mimeType })
      .from(archivedAssets)
      .innerJoin(savedItems, eq(savedItems.id, archivedAssets.itemId))
      .where(
        and(eq(archivedAssets.id, input.assetId), isNull(savedItems.deletedAt)),
      )
    if (!asset?.mime.startsWith('image/'))
      throw new LibraryInputError('Choose an archived image.')
    const catalog = await db.select().from(colorSwatches).limit(5000)
    const matches = input.palette.flatMap((p) =>
      catalog
        .map((s) => ({
          hex: p.hex,
          swatchId: s.id,
          distance: colorDistance(parseColor(p.hex), parseColor(s.hex)),
        }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 3),
    )
    const [result] = await db
      .insert(colorAnalyses)
      .values({ ...input, matches })
      .returning({ id: colorAnalyses.id })
    return { analysisId: result.id, matches }
  }
  if (action === 'site-product-gallery') {
    const input = z
      .object({ url: z.url().max(2000) })
      .strict()
      .parse(raw)
    const resource = await readCatalogResource(input.url)
    if (resource.mime !== 'text/html')
      throw new LibraryInputError('Use a public product detail page.')
    return parseProductGallery(resource.bytes.toString('utf8'), resource.url)
  }
  if (action === 'site-catalog-preview') {
    const input = z
      .object({ url: z.url().max(2000) })
      .strict()
      .parse(raw)
    const resource = await readCatalogResource(input.url)
    if (resource.mime !== 'text/html')
      throw new LibraryInputError('Use an HTML product collection page.')
    await audit(db, 'catalog_preview', actor, new URL(resource.url).hostname)
    return parseSiteCatalog(resource.bytes.toString('utf8'), resource.url)
  }
  if (action === 'site-swatch-image') {
    const input = z
      .object({ url: z.url().max(2000), name: z.string().min(1).max(200) })
      .strict()
      .parse(raw)
    const resource = await readCatalogResource(input.url, 10 * 1024 * 1024)
    const mime = mediaType(resource.bytes)
    if (!mime?.startsWith('image/'))
      throw new LibraryInputError('Source is not a supported swatch image.')
    const hash = createHash('sha256').update(resource.bytes).digest('hex')
    const item = (await workspaceMutation(
      db,
      'swatch-image',
      { hash, name: input.name },
      actor,
    )) as { id: string }
    const [existing] = await db
      .select()
      .from(archivedAssets)
      .where(
        and(
          eq(archivedAssets.itemId, item.id),
          eq(archivedAssets.sha256, hash),
        ),
      )
    if (existing) return { itemId: item.id, assetId: existing.id }
    const store = mediaStore(),
      key = `${item.id}/${hash}`
    await store.put(key, resource.bytes, mime)
    const [asset] = await db
      .insert(archivedAssets)
      .values({
        itemId: item.id,
        bucket: store.bucket,
        objectKey: key,
        mimeType: mime,
        sha256: hash,
        byteSize: resource.bytes.length,
        ...(await imageDimensions(resource.bytes, mime)),
        role: 'original',
        originalUrl: resource.url,
      })
      .onConflictDoNothing()
      .returning({ id: archivedAssets.id })
    await db
      .update(savedItems)
      .set({ archiveStatus: 'archived' })
      .where(eq(savedItems.id, item.id))
    return {
      itemId: item.id,
      assetId:
        asset?.id ??
        (
          await db
            .select()
            .from(archivedAssets)
            .where(
              and(
                eq(archivedAssets.itemId, item.id),
                eq(archivedAssets.sha256, hash),
              ),
            )
        )[0].id,
    }
  }
  if (action === 'color-set-save') {
    const input = z
      .object({
        name: z.string().trim().min(1).max(100),
        brand: z.string().trim().max(100),
        sourceUrl: z
          .url()
          .refine((x) => new URL(x).protocol === 'https:')
          .nullable()
          .optional(),
      })
      .strict()
      .parse(raw)
    const [set] = await db
      .insert(colorSets)
      .values(input)
      .onConflictDoUpdate({
        target: colorSets.name,
        set: { ...input, deletedAt: null },
      })
      .returning()
    return { set }
  }
  if (action === 'color-set-update') {
    const x = z
      .object({
        id: z.uuid(),
        patch: z
          .object({
            name: z.string().trim().min(1).max(200).optional(),
            brand: z.string().trim().max(100).optional(),
            sourceUrl: z
              .url()
              .refine((v) => /^https?:\/\//.test(v))
              .nullable()
              .optional(),
            favorite: z.boolean().optional(),
            pinned: z.boolean().optional(),
          })
          .strict(),
      })
      .strict()
      .parse(raw)
    await db.update(colorSets).set(x.patch).where(eq(colorSets.id, x.id))
    return { ok: true }
  }
  if (action === 'color-set-delete') {
    const x = z.object({ id: z.uuid() }).strict().parse(raw)
    const [job] = await db
      .select({ id: catalogImports.id })
      .from(catalogImports)
      .where(
        and(
          sql`${catalogImports.status} in ('queued','running','paused')`,
          sql`exists(select 1 from catalog_import_tasks where import_id=${catalogImports.id} and set_id=${x.id}::uuid)`,
        ),
      )
    if (job)
      throw new LibraryInputError(
        'Cancel or finish the active catalog import before removing its set.',
      )
    // Delete grouping only; keep all swatches and their private media.
    await db.transaction(async (tx) => {
      await tx.delete(colorSetSwatches).where(eq(colorSetSwatches.setId, x.id))
      await tx
        .update(colorSwatches)
        .set({ colorSetId: null })
        .where(eq(colorSwatches.colorSetId, x.id))
      await tx
        .update(colorSets)
        .set({ deletedAt: new Date() })
        .where(eq(colorSets.id, x.id))
    })
    return { ok: true }
  }
  if (action === 'swatches-edit') {
    const x = z
      .object({
        ids: z.array(z.uuid()).min(1).max(500),
        patch: z
          .object({
            name: z.string().trim().min(1).max(200).optional(),
            brand: z.string().trim().max(100).optional(),
            hex: z
              .string()
              .regex(/^#[A-Fa-f0-9]{6}$/)
              .transform((v) => v.toUpperCase())
              .optional(),
            productUrl: z
              .url()
              .refine((v) => /^https?:\/\//.test(v))
              .nullable()
              .optional(),
            favorite: z.boolean().optional(),
            pinned: z.boolean().optional(),
            workflow: z.enum(['new', 'used', 'done']).optional(),
            notes: z.string().max(20000).optional(),
            hashtags: z
              .array(
                z
                  .string()
                  .regex(/^[\p{L}\p{N}_]+$/u)
                  .max(100),
              )
              .max(100)
              .transform((v) => [...new Set(v.map((t) => t.toLowerCase()))])
              .optional(),
            altText: z.string().max(2000).nullable().optional(),
            trashed: z.boolean().optional(),
          })
          .strict(),
        setId: z.uuid().optional(),
      })
      .strict()
      .parse(raw)
    if (x.setId) {
      const [set] = await db
        .select()
        .from(colorSets)
        .where(eq(colorSets.id, x.setId))
      if (!set) throw new LibraryInputError('Color set not found.')
    }
    const { trashed, ...patch } = x.patch
    await db.transaction(async (tx) => {
      if (Object.keys(patch).length || trashed !== undefined)
        await tx
          .update(colorSwatches)
          .set({
            ...patch,
            ...(trashed === undefined
              ? {}
              : { deletedAt: trashed ? new Date() : null }),
          })
          .where(inArray(colorSwatches.id, x.ids))
      if (x.setId) {
        await tx
          .delete(colorSetSwatches)
          .where(inArray(colorSetSwatches.swatchId, x.ids))
        await tx
          .update(colorSwatches)
          .set({ colorSetId: x.setId })
          .where(inArray(colorSwatches.id, x.ids))
        await tx
          .insert(colorSetSwatches)
          .values(x.ids.map((swatchId) => ({ swatchId, setId: x.setId! })))
          .onConflictDoNothing()
      }
    })
    return { ok: true }
  }
  if (action === 'swatches-trash-list')
    return {
      swatches: await db
        .select()
        .from(colorSwatches)
        .where(isNotNull(colorSwatches.deletedAt))
        .limit(500),
    }
  if (action === 'swatches-import') {
    const row = z
      .object({
        colorSetId: z.uuid().nullable().optional(),
        imageUrl: z
          .url()
          .refine((x) => new URL(x).protocol === 'https:')
          .nullable()
          .optional(),
        brand: z.string().trim().max(100).default(''),
        name: z.string().trim().min(1).max(200),
        color: z.string().max(100),
        productUrl: z
          .url()
          .refine((x) => /^https?:\/\//.test(x))
          .nullable()
          .optional(),
        imageItemId: z.uuid().nullable().optional(),
        source: z.string().max(200).default('user'),
      })
      .strict()
    const input = z
      .object({ rows: z.array(row).min(1).max(100) })
      .strict()
      .parse(raw)
    for (const setId of new Set(
      input.rows.map((x) => x.colorSetId).filter(Boolean),
    )) {
      const [set] = await db
        .select()
        .from(colorSets)
        .where(eq(colorSets.id, setId!))
      if (!set) throw new LibraryInputError('Color set not found.')
    }
    let values: (typeof colorSwatches.$inferInsert)[]
    try {
      values = input.rows
        .map((x) => ({
          ...x,
          hex: hexColor(parseColor(x.color)),
          originalValue: x.color,
        }))
        .map(({ color, ...x }) => x)
    } catch (error) {
      throw new LibraryInputError((error as Error).message)
    }
    for (const value of values) {
      if (value.colorSetId) continue
      const name = value.brand || 'Unbranded'
      await db
        .insert(colorSets)
        .values({ name, brand: value.brand })
        .onConflictDoNothing()
      const [set] = await db
        .select()
        .from(colorSets)
        .where(eq(colorSets.name, name))
      value.colorSetId = set.id
    }
    const result = await db
      .insert(colorSwatches)
      .values(values)
      .onConflictDoNothing()
      .returning({ id: colorSwatches.id })
    for (const value of values) {
      if (!value.colorSetId) continue
      const [swatch] = await db
        .select({ id: colorSwatches.id })
        .from(colorSwatches)
        .where(
          and(
            eq(colorSwatches.brand, value.brand!),
            eq(colorSwatches.name, value.name),
            eq(colorSwatches.hex, value.hex),
          ),
        )
      if (swatch)
        await db
          .insert(colorSetSwatches)
          .values({ setId: value.colorSetId, swatchId: swatch.id })
          .onConflictDoNothing()
    }
    return { saved: result.length, duplicates: values.length - result.length }
  }
  if (action === 'swatch-image') {
    const x = z
      .object({
        hash: z.string().regex(/^[a-f0-9]{64}$/),
        name: z.string().max(500),
      })
      .strict()
      .parse(raw)
    const url = `https://local.invalid/swatches/${x.hash}`
    const [item] = await db
      .insert(savedItems)
      .values({
        canonicalUrl: url,
        originalUrl: url,
        source: 'local',
        title: x.name,
      })
      .onConflictDoNothing()
      .returning({ id: savedItems.id })
    if (item) return item
    const [existing] = await db
      .select({ id: savedItems.id })
      .from(savedItems)
      .where(eq(savedItems.canonicalUrl, url))
    return existing
  }
  if (action === 'items-bulk') {
    const x = z
      .object({
        ids,
        kind: z.enum(['move', 'trash', 'restore', 'edit']),
        collectionId: z.uuid().nullable().optional(),
        patch: z
          .object({
            favorite: z.boolean().optional(),
            pinned: z.boolean().optional(),
            workflow: z.enum(['new', 'done', 'used']).optional(),
            title: z.string().max(500).optional(),
            notes: z.string().max(20000).optional(),
            creator: z.string().max(500).optional(),
            caption: z.string().max(20000).optional(),
            altText: z.string().max(2000).optional(),
            hashtags: z.string().max(8000).optional(),
            relatedLinks: relatedLinksInput.optional(),
            tagMode: z.enum(['add', 'replace', 'remove']).default('add'),
            metadataMode: z.enum(['merge', 'replace']).default('merge'),
            metadata: z
              .record(
                z
                  .string()
                  .min(1)
                  .max(80)
                  .refine(
                    (x) =>
                      ![
                        'caption',
                        'creator',
                        '__proto__',
                        'constructor',
                        'prototype',
                      ].includes(x),
                  ),
                z.union([
                  z.string().max(2000),
                  z.number().finite(),
                  z.boolean(),
                  z.null(),
                ]),
              )
              .optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .parse(raw)
    return db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(741922)`)
      await lockMetadata(tx)
      const members = await tx
        .select()
        .from(savedItems)
        .where(inArray(savedItems.id, x.ids))
        .orderBy(savedItems.id)
        .for('update')
      if (members.length !== x.ids.length)
        throw new LibraryInputError('Some selected items no longer exist.')
      if (x.kind === 'move') {
        if (x.collectionId === undefined)
          throw new LibraryInputError('Choose a destination.')
        if (x.collectionId) {
          const [c] = await tx
            .select()
            .from(collections)
            .where(eq(collections.id, x.collectionId))
            .for('key share')
          if (!c) throw new LibraryInputError('Collection no longer exists.')
        }
        await validateMetadataChanges(
          tx,
          members.map((item) => ({
            id: item.id,
            values: item.metadataOverrides,
            scopes: x.collectionId ? [x.collectionId] : [],
          })),
        )
        await tx
          .delete(itemCollections)
          .where(inArray(itemCollections.itemId, x.ids))
        if (x.collectionId)
          await tx.insert(itemCollections).values(
            x.ids.map((itemId) => ({
              itemId,
              collectionId: x.collectionId!,
            })),
          )
      } else if (x.kind === 'trash' || x.kind === 'restore') {
        await tx
          .update(savedItems)
          .set({ deletedAt: x.kind === 'trash' ? new Date() : null })
          .where(inArray(savedItems.id, x.ids))
        if (x.kind === 'trash')
          await tx
            .update(captureJobItems)
            .set({ status: 'skipped' })
            .where(
              and(
                inArray(captureJobItems.itemId, x.ids),
                eq(captureJobItems.status, 'queued'),
              ),
            )
      } else {
        if (!x.patch) throw new LibraryInputError('Choose fields to edit.')
        const {
          hashtags,
          tagMode,
          metadata,
          metadataMode,
          caption,
          creator,
          ...patch
        } = x.patch
        const added =
          hashtags === undefined ? undefined : normalizeTags(hashtags)
        if (metadata !== undefined)
          await validateMetadataChanges(
            tx,
            members.map((item) => ({
              id: item.id,
              values: {
                ...(metadataMode === 'replace' ? {} : item.metadataOverrides),
                ...metadata,
              },
            })),
          )
        for (const item of members) {
          const old = item.manualHashtags
          const manualHashtags =
            added === undefined
              ? old
              : tagMode === 'replace'
                ? added
                : tagMode === 'remove'
                  ? old.filter((t) => !added.includes(t))
                  : [...new Set([...old, ...added])]
          if (manualHashtags.length > 100)
            throw new LibraryInputError(
              'Each item can have at most 100 manual hashtags.',
            )
          await tx
            .update(savedItems)
            .set({
              ...patch,
              manualHashtags,
              metadataOverrides: {
                ...(metadataMode === 'replace'
                  ? Object.fromEntries(
                      Object.entries(item.metadataOverrides).filter(([k]) =>
                        ['caption', 'creator'].includes(k),
                      ),
                    )
                  : item.metadataOverrides),
                ...metadata,
                ...(caption === undefined ? {} : { caption }),
                ...(creator === undefined ? {} : { creator }),
              },
            })
            .where(eq(savedItems.id, item.id))
        }
      }
      await tx.insert(auditEvents).values({
        kind: `items_${x.kind}`,
        actor,
        detail: `${members.length} selected items`,
      })
      return { saved: members.length }
    })
  }
  throw new LibraryInputError('Unknown workspace action.')
}
