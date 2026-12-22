import { eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import type { getDb } from '../../db/client.server'
import {
  appSettings,
  collections,
  collectionPalettes,
  colorSets,
  metadataProperties,
  savedItems,
  itemCollections,
  itemMetadata,
  auditEvents,
} from '../../db/schema'
import {
  collectionSettingsInput,
  effectiveProperties,
  matchesPropertyType,
  propertySaveInput,
  propertyTypeInput,
  type PropertyDefinition,
} from '../../domain/metadata/properties'
import { LibraryInputError } from '../../domain/items/errors'

type Db = ReturnType<typeof getDb>
type Store = Pick<Db, 'select' | 'insert' | 'update' | 'delete' | 'execute'>
export const lockMetadata = (db: Store) =>
  db.execute(sql`select pg_advisory_xact_lock(741930)`)

async function requireCollection(db: Store, id: string) {
  const [collection] = await db
    .select()
    .from(collections)
    .where(eq(collections.id, id))
  if (!collection) throw new LibraryInputError('Collection no longer exists.')
  return collection
}
export async function readMetadataSettings(
  db: Store,
  collectionId: string | null,
) {
  const collection = collectionId
    ? await requireCollection(db, collectionId)
    : null
  const [settings] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.id, 1))
  const definitions = await db.select().from(metadataProperties)
  const selected = collectionId
    ? await db
        .select()
        .from(collectionPalettes)
        .where(eq(collectionPalettes.collectionId, collectionId))
    : []
  const selectedIds = selected.map((x) => x.paletteId)
  const paletteRows = await db
    .select({
      id: colorSets.id,
      name: colorSets.name,
      deletedAt: colorSets.deletedAt,
    })
    .from(colorSets)
    .where(
      selectedIds.length
        ? or(isNull(colorSets.deletedAt), inArray(colorSets.id, selectedIds))
        : isNull(colorSets.deletedAt),
    )
  const palettes = paletteRows.map((x) => ({
    id: x.id,
    name: x.deletedAt ? `${x.name} (in Trash)` : x.name,
  }))
  return {
    collection,
    globalDefaultType: settings?.metadataDefaultType ?? 'string',
    effectiveDefaultType:
      collection?.metadataDefaultType ??
      settings?.metadataDefaultType ??
      'string',
    definitions: effectiveProperties(definitions, collectionId),
    globalDefinitions: effectiveProperties(definitions, null),
    palettes,
    paletteIds: selected.map((x) => x.paletteId),
  }
}

// Read stored source values only when no owner override exists. No values are coerced.
async function storedMetadata(db: Store, ids?: string[]) {
  const items = await db
    .select({ id: savedItems.id, values: savedItems.metadataOverrides })
    .from(savedItems)
    .where(ids ? inArray(savedItems.id, ids) : undefined)
  const memberships = await db
    .select()
    .from(itemCollections)
    .where(ids ? inArray(itemCollections.itemId, ids) : undefined)
  const originals = await db
    .select()
    .from(itemMetadata)
    .where(ids ? inArray(itemMetadata.itemId, ids) : undefined)
    .orderBy(itemMetadata.createdAt, itemMetadata.id)
  const sourceByItem = new Map<string, Record<string, unknown>>()
  const scopesByItem = new Map<string, string[]>()
  for (const original of originals) {
    const values =
      sourceByItem.get(original.itemId) ??
      (Object.create(null) as Record<string, unknown>)
    values[original.key] = original.value
    sourceByItem.set(original.itemId, values)
  }
  for (const membership of memberships) {
    const scopes = scopesByItem.get(membership.itemId) ?? []
    scopes.push(membership.collectionId)
    scopesByItem.set(membership.itemId, scopes)
  }
  return items.map((item) => ({
    ...item,
    sourceValues: sourceByItem.get(item.id) ?? {},
    values: { ...sourceByItem.get(item.id), ...item.values },
    scopes: scopesByItem.get(item.id) ?? [],
  }))
}
function applicable(definitions: PropertyDefinition[], scopes: string[]) {
  return (scopes.length ? scopes : [null]).flatMap((scope) =>
    effectiveProperties(definitions, scope),
  )
}
export async function validateMetadataChanges(
  db: Store,
  changes: { id: string; values: Record<string, unknown>; scopes?: string[] }[],
) {
  if (!changes.length) return
  const definitions = await db.select().from(metadataProperties)
  if (!definitions.length) return
  const stored = await storedMetadata(
    db,
    changes.map((x) => x.id),
  )
  for (const change of changes) {
    const item = stored.find((x) => x.id === change.id)
    const values = { ...item?.sourceValues, ...change.values }
    for (const definition of applicable(
      definitions,
      change.scopes ?? item?.scopes ?? [],
    )) {
      if (!matchesPropertyType(values[definition.key], definition.type))
        throw new LibraryInputError(
          `${definition.key} must be ${definition.type}. Other changes were not saved.`,
        )
    }
  }
}
export async function validateItemMetadata(
  db: Store,
  id: string,
  values: Record<string, unknown>,
  scopes?: string[],
) {
  return validateMetadataChanges(db, [{ id, values, scopes }])
}

export async function mutateMetadataSettings(
  db: Db,
  action: string,
  raw: unknown,
  actor: string,
) {
  return db.transaction(async (tx) => {
    await lockMetadata(tx)
    if (action === 'collection-settings-save') {
      const input = collectionSettingsInput.parse(raw)
      await requireCollection(tx, input.collectionId)
      if (input.paletteIds.length) {
        const linked = await tx
          .select()
          .from(collectionPalettes)
          .where(eq(collectionPalettes.collectionId, input.collectionId))
        const palettes = await tx
          .select()
          .from(colorSets)
          .where(
            or(
              isNull(colorSets.deletedAt),
              linked.length
                ? inArray(
                    colorSets.id,
                    linked.map((x) => x.paletteId),
                  )
                : undefined,
            ),
          )
        if (input.paletteIds.some((id) => !palettes.some((x) => x.id === id)))
          throw new LibraryInputError('An associated palette no longer exists.')
      }
      await tx
        .update(collections)
        .set({
          types: input.types,
          hashtags: input.hashtags,
          metadataDefaultType: input.defaultType,
        })
        .where(eq(collections.id, input.collectionId))
      await tx
        .delete(collectionPalettes)
        .where(eq(collectionPalettes.collectionId, input.collectionId))
      if (input.paletteIds.length)
        await tx.insert(collectionPalettes).values(
          input.paletteIds.map((paletteId) => ({
            collectionId: input.collectionId,
            paletteId,
          })),
        )
    } else if (action === 'metadata-default-save') {
      const { type } = z.object({ type: propertyTypeInput }).strict().parse(raw)
      await tx
        .insert(appSettings)
        .values({ id: 1, metadataDefaultType: type })
        .onConflictDoUpdate({
          target: appSettings.id,
          set: { metadataDefaultType: type },
        })
    } else if (
      action === 'metadata-property-save' ||
      action === 'metadata-property-inherit'
    ) {
      const input =
        action === 'metadata-property-save'
          ? propertySaveInput.parse(raw)
          : z
              .object({
                collectionId: z.uuid(),
                key: propertySaveInput.shape.key,
                confirmImpact: z.boolean().default(false),
              })
              .strict()
              .parse(raw)
      if (input.collectionId) await requireCollection(tx, input.collectionId)
      const before = await tx.select().from(metadataProperties)
      const existing = before.find(
        (x) => x.collectionId === input.collectionId && x.key === input.key,
      )
      if (
        action === 'metadata-property-inherit' &&
        !before.some((x) => x.collectionId === null && x.key === input.key)
      )
        throw new LibraryInputError(
          'No global definition exists for this property.',
        )
      if (action === 'metadata-property-inherit' && !existing)
        throw new LibraryInputError(
          'This property already inherits its global definition.',
        )
      const next = before.filter((x) => x !== existing)
      if (action === 'metadata-property-save' && 'type' in input)
        next.push({
          id: existing?.id ?? 'pending',
          collectionId: input.collectionId,
          key: input.key,
          type: input.type,
        })
      let affected = 0,
        incompatible = 0
      for (const item of await storedMetadata(tx)) {
        if (
          item.values[input.key] === null ||
          item.values[input.key] === undefined
        )
          continue
        const oldTypes = applicable(before, item.scopes)
          .filter((x) => x.key === input.key)
          .map((x) => x.type)
          .sort()
          .join(',')
        const newDefinitions = applicable(next, item.scopes).filter(
          (x) => x.key === input.key,
        )
        if (
          oldTypes ===
          newDefinitions
            .map((x) => x.type)
            .sort()
            .join(',')
        )
          continue
        affected++
        if (
          newDefinitions.some(
            (x) => !matchesPropertyType(item.values[input.key], x.type),
          )
        )
          incompatible++
      }
      if (incompatible)
        throw new LibraryInputError(
          `Type change blocked: ${incompatible} post${incompatible === 1 ? ' has' : 's have'} incompatible values for ${input.key}. Fix those values first. No values were changed.`,
        )
      if (affected && !input.confirmImpact)
        return {
          requiresConfirmation: true,
          affected,
          message: `This definition change affects ${affected} post${affected === 1 ? '' : 's'} with existing ${input.key} values. Values will be preserved.`,
        }
      if (action === 'metadata-property-inherit')
        await tx
          .delete(metadataProperties)
          .where(eq(metadataProperties.id, existing!.id))
      else if ('type' in input) {
        if (existing)
          await tx
            .update(metadataProperties)
            .set({ type: input.type })
            .where(eq(metadataProperties.id, existing.id))
        else
          await tx.insert(metadataProperties).values({
            collectionId: input.collectionId,
            key: input.key,
            type: input.type,
          })
      }
    } else throw new LibraryInputError('Unknown metadata settings action.')
    await tx.insert(auditEvents).values({
      kind: action.replaceAll('-', '_'),
      actor,
      detail: 'Metadata settings updated; post values preserved.',
    })
    return { saved: true }
  })
}
