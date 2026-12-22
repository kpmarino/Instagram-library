import { eq, inArray, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import type { getDb } from '../../db/client.server'
import {
  appSettings,
  collections,
  collectionTypes,
  collectionTypeMemberships,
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
  inheritedProperties,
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
async function typeAssignments(db: Store) {
  const rows = await db.select().from(collectionTypeMemberships)
  const result = new Map<string, string[]>()
  for (const row of rows)
    result.set(row.collectionId, [
      ...(result.get(row.collectionId) ?? []),
      row.collectionTypeId,
    ])
  return result
}
async function requireCollectionType(db: Store, id: string) {
  const [type] = await db
    .select()
    .from(collectionTypes)
    .where(eq(collectionTypes.id, id))
  if (!type) throw new LibraryInputError('Collection type no longer exists.')
  return type
}
export async function readMetadataSettings(
  db: Store,
  collectionId: string | null,
  collectionTypeId: string | null = null,
) {
  if (collectionId && collectionTypeId)
    throw new LibraryInputError('Choose one metadata scope.')
  const collection = collectionId
    ? await requireCollection(db, collectionId)
    : null
  const collectionType = collectionTypeId
    ? await requireCollectionType(db, collectionTypeId)
    : null
  const [settings] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.id, 1))
  const definitions = await db.select().from(metadataProperties)
  const assignments = await typeAssignments(db)
  const typeIds = collectionTypeId
    ? [collectionTypeId]
    : (assignments.get(collectionId ?? '') ?? [])
  const catalog = await db
    .select()
    .from(collectionTypes)
    .orderBy(collectionTypes.name)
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
  return {
    collection,
    collectionType,
    collectionTypes: catalog,
    typeIds: collectionId ? typeIds : [],
    globalDefaultType: settings?.metadataDefaultType ?? 'string',
    effectiveDefaultType:
      collection?.metadataDefaultType ??
      settings?.metadataDefaultType ??
      'string',
    definitions: effectiveProperties(definitions, collectionId, typeIds),
    inheritedDefinitions: inheritedProperties(
      definitions,
      collectionTypeId ? [] : typeIds,
    ),
    globalDefinitions: effectiveProperties(definitions, null),
    palettes: paletteRows.map((x) => ({
      id: x.id,
      name: x.deletedAt ? `${x.name} (in Trash)` : x.name,
    })),
    paletteIds: selectedIds,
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
function applicable(
  definitions: PropertyDefinition[],
  scopes: string[],
  assignments: Map<string, string[]>,
) {
  return (scopes.length ? scopes : [null]).flatMap((scope) =>
    effectiveProperties(definitions, scope, assignments.get(scope ?? '') ?? []),
  )
}
export async function validateMetadataChanges(
  db: Store,
  changes: { id: string; values: Record<string, unknown>; scopes?: string[] }[],
) {
  if (!changes.length) return
  const definitions = await db.select().from(metadataProperties)
  if (!definitions.length) return
  const assignments = await typeAssignments(db)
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
      assignments,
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

function assertUnambiguous(
  definitions: PropertyDefinition[],
  assignments: Map<string, string[]>,
) {
  for (const [collectionId, typeIds] of assignments)
    effectiveProperties(definitions, collectionId, typeIds)
}
async function checkImpact(
  db: Store,
  before: PropertyDefinition[],
  after: PropertyDefinition[],
  oldAssignments: Map<string, string[]>,
  newAssignments: Map<string, string[]>,
  confirmed: boolean,
  key?: string,
) {
  assertUnambiguous(after, newAssignments)
  let affected = 0,
    incompatible = 0
  for (const item of await storedMetadata(db)) {
    const previous = applicable(before, item.scopes, oldAssignments)
    const next = applicable(after, item.scopes, newAssignments)
    let changed = false,
      invalid = false
    for (const field of key
      ? [key]
      : new Set([...previous, ...next].map((x) => x.key))) {
      if (item.values[field] === null || item.values[field] === undefined)
        continue
      const oldTypes = [
        ...new Set(previous.filter((x) => x.key === field).map((x) => x.type)),
      ]
        .sort()
        .join(',')
      const nextFields = next.filter((x) => x.key === field)
      const newTypes = [...new Set(nextFields.map((x) => x.type))]
        .sort()
        .join(',')
      if (oldTypes === newTypes) continue
      changed = true
      if (
        nextFields.some((x) => !matchesPropertyType(item.values[field], x.type))
      )
        invalid = true
    }
    if (changed) affected++
    if (invalid) incompatible++
  }
  if (incompatible)
    throw new LibraryInputError(
      `Type change blocked: ${incompatible} post${incompatible === 1 ? ' has' : 's have'} incompatible values${key ? ` for ${key}` : ''}. Fix those values first. No values were changed.`,
    )
  if (affected && !confirmed)
    return {
      requiresConfirmation: true,
      affected,
      message: `This change affects ${affected} post${affected === 1 ? '' : 's'} with existing metadata. Values will be preserved.`,
    }
}

export async function mutateMetadataSettings(
  db: Db,
  action: string,
  raw: unknown,
  actor: string,
) {
  return db.transaction(async (tx) => {
    await lockMetadata(tx)
    if (action === 'collection-type-save') {
      const input = z
        .object({
          id: z.uuid().optional(),
          name: z.string().trim().min(1).max(80),
        })
        .strict()
        .parse(raw)
      const [duplicate] = await tx
        .select()
        .from(collectionTypes)
        .where(sql`lower(${collectionTypes.name})=lower(${input.name})`)
      if (duplicate && duplicate.id !== input.id)
        throw new LibraryInputError(
          'A collection type with this name already exists.',
        )
      if (input.id) {
        await requireCollectionType(tx, input.id)
        await tx
          .update(collectionTypes)
          .set({ name: input.name })
          .where(eq(collectionTypes.id, input.id))
      } else await tx.insert(collectionTypes).values({ name: input.name })
    } else if (action === 'collection-settings-save') {
      const input = collectionSettingsInput.parse(raw)
      await requireCollection(tx, input.collectionId)
      const catalog = await tx.select().from(collectionTypes)
      if (input.typeIds.some((id) => !catalog.some((type) => type.id === id)))
        throw new LibraryInputError('A collection type no longer exists.')
      const assignments = await typeAssignments(tx)
      const nextAssignments = new Map(assignments)
      nextAssignments.set(input.collectionId, input.typeIds)
      const definitions = await tx.select().from(metadataProperties)
      const impact = await checkImpact(
        tx,
        definitions,
        definitions,
        assignments,
        nextAssignments,
        input.confirmImpact,
      )
      if (impact) return impact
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
          hashtags: input.hashtags,
          metadataDefaultType: input.defaultType,
        })
        .where(eq(collections.id, input.collectionId))
      await tx
        .delete(collectionTypeMemberships)
        .where(eq(collectionTypeMemberships.collectionId, input.collectionId))
      if (input.typeIds.length)
        await tx.insert(collectionTypeMemberships).values(
          input.typeIds.map((collectionTypeId) => ({
            collectionId: input.collectionId,
            collectionTypeId,
          })),
        )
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
      const input = z
        .object({
          collectionId: z.uuid().optional(),
          type: propertyTypeInput.nullable(),
        })
        .strict()
        .parse(raw)
      if (input.collectionId) {
        await requireCollection(tx, input.collectionId)
        await tx
          .update(collections)
          .set({ metadataDefaultType: input.type })
          .where(eq(collections.id, input.collectionId))
      } else {
        if (!input.type)
          throw new LibraryInputError('Choose a global default type.')
        await tx
          .insert(appSettings)
          .values({ id: 1, metadataDefaultType: input.type })
          .onConflictDoUpdate({
            target: appSettings.id,
            set: { metadataDefaultType: input.type },
          })
      }
    } else if (
      action === 'metadata-property-save' ||
      action === 'metadata-property-inherit'
    ) {
      const input = z
        .object({
          ...propertySaveInput.shape,
          type: propertyTypeInput.optional(),
        })
        .strict()
        .refine(
          (x) => !(x.collectionId && x.collectionTypeId),
          'Choose one metadata scope.',
        )
        .parse(raw)
      if (action === 'metadata-property-save' && !input.type)
        throw new LibraryInputError('Choose a property type.')
      if (
        action === 'metadata-property-inherit' &&
        !input.collectionId &&
        !input.collectionTypeId
      )
        throw new LibraryInputError('Choose a collection or collection type.')
      if (input.collectionId) await requireCollection(tx, input.collectionId)
      if (input.collectionTypeId)
        await requireCollectionType(tx, input.collectionTypeId)
      const before = await tx.select().from(metadataProperties)
      const existing = before.find(
        (x) =>
          x.collectionId === input.collectionId &&
          x.collectionTypeId === input.collectionTypeId &&
          x.key === input.key,
      )
      const assignments = await typeAssignments(tx)
      const inherited = effectiveProperties(
        before,
        null,
        input.collectionId ? (assignments.get(input.collectionId) ?? []) : [],
      )
      if (
        action === 'metadata-property-inherit' &&
        !inherited.some((x) => x.key === input.key)
      )
        throw new LibraryInputError(
          'No inherited definition exists for this property.',
        )
      if (action === 'metadata-property-inherit' && !existing)
        throw new LibraryInputError(
          'This property already inherits its definition.',
        )
      const next = before.filter((x) => x !== existing)
      if (action === 'metadata-property-save')
        next.push({
          id: existing?.id ?? 'pending',
          collectionId: input.collectionId,
          collectionTypeId: input.collectionTypeId,
          key: input.key,
          type: input.type!,
        })
      const impact = await checkImpact(
        tx,
        before,
        next,
        assignments,
        assignments,
        input.confirmImpact,
        input.key,
      )
      if (impact) return impact
      if (action === 'metadata-property-inherit')
        await tx
          .delete(metadataProperties)
          .where(eq(metadataProperties.id, existing!.id))
      else if (input.type) {
        if (existing)
          await tx
            .update(metadataProperties)
            .set({ type: input.type })
            .where(eq(metadataProperties.id, existing.id))
        else
          await tx.insert(metadataProperties).values({
            collectionId: input.collectionId,
            collectionTypeId: input.collectionTypeId,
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
