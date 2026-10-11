import { and, eq, inArray, sql, desc, isNull, isNotNull } from 'drizzle-orm'
import { z } from 'zod'
import type { getDb } from '../../db/client.server'
import {
  savedItems,
  collections,
  itemCollections,
  archivedAssets,
  colorSwatches,
  appSettings,
  auditEvents,
  aiRequests,
  captureJobItems,
  colorAnalyses,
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
export async function workspaceView(db: DB, view: string) {
  if (view === 'colors')
    return {
      swatches: await db
        .select()
        .from(colorSwatches)
        .orderBy(colorSwatches.brand, colorSwatches.name)
        .limit(5000),
    }
  if (view === 'settings') {
    const [s] = await db.select().from(appSettings)
    return {
      preferences: preferencesInput.parse(s?.preferences ?? {}),
      ai: aiPolicyInput.parse(s?.ai ?? {}),
      providerConfigured: false,
    }
  }
  if (view === 'admin')
    return {
      events: await db
        .select()
        .from(auditEvents)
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
        preferences: preferencesInput.optional(),
        ai: aiPolicyInput.optional(),
      })
      .strict()
      .parse(raw)
    if (!input.preferences && !input.ai)
      throw new LibraryInputError('Choose settings to update.')
    if (input.ai?.enabled)
      throw new LibraryInputError(
        'Configure and verify a server-side provider adapter before enabling external AI.',
      )
    await db
      .insert(appSettings)
      .values({ id: 1, ...input })
      .onConflictDoUpdate({ target: appSettings.id, set: input })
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
      })
      .strict()
      .parse(raw)
    const { id, ...patch } = x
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
  if (action === 'swatches-import') {
    const row = z
      .object({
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
    const result = await db
      .insert(colorSwatches)
      .values(values)
      .onConflictDoNothing()
      .returning({ id: colorSwatches.id })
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
