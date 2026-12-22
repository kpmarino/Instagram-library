import { LibraryInputError } from '../items/errors'
import { z } from 'zod'

export const propertyTypes = ['string', 'integer', 'number', 'boolean'] as const
export const propertyTypeInput = z.enum(propertyTypes)
export type PropertyType = z.infer<typeof propertyTypeInput>
export const propertyKeyInput = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(
    /^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u,
    'Use letters, numbers, spaces, underscores or hyphens.',
  )
  .refine(
    (key) =>
      !['caption', 'creator', '__proto__', 'constructor', 'prototype'].includes(
        key.toLowerCase(),
      ),
    'This property name is reserved.',
  )
export const labelsInput = z
  .array(z.string().trim().min(1).max(80))
  .max(30)
  .transform((values) => [
    ...new Map(values.map((value) => [value.toLowerCase(), value])).values(),
  ])
export function parseLabels(text: string) {
  return labelsInput.parse(
    text
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  )
}
export type PropertyDefinition = {
  id: string
  collectionId: string | null
  collectionTypeId?: string | null
  key: string
  type: PropertyType
}
export function effectiveProperties(
  definitions: PropertyDefinition[],
  collectionId: string | null,
  collectionTypeIds: string[] = [],
) {
  const result = new Map<string, PropertyDefinition>()
  for (const d of definitions)
    if (d.collectionId === null && !d.collectionTypeId) result.set(d.key, d)
  const local = new Map(
    definitions
      .filter((d) => collectionId && d.collectionId === collectionId)
      .map((d) => [d.key, d]),
  )
  const typed = new Map<string, PropertyDefinition>()
  for (const d of definitions)
    if (d.collectionTypeId && collectionTypeIds.includes(d.collectionTypeId)) {
      const other = typed.get(d.key)
      if (other && other.type !== d.type && !local.has(d.key))
        throw new LibraryInputError(
          `Conflicting types for ${d.key}. Add a collection override or adjust the type definitions.`,
        )
      typed.set(d.key, d)
    }
  for (const d of typed.values()) result.set(d.key, d)
  for (const d of local.values()) result.set(d.key, d)
  return [...result.values()].sort((a, b) => a.key.localeCompare(b.key))
}
// A conflicting inherited key has no safe reset target, even when a local override resolves it.
export function inheritedProperties(
  definitions: PropertyDefinition[],
  collectionTypeIds: string[],
) {
  const typesByKey = new Map<string, Set<PropertyType>>()
  for (const definition of definitions)
    if (
      definition.collectionTypeId &&
      collectionTypeIds.includes(definition.collectionTypeId)
    ) {
      const types = typesByKey.get(definition.key) ?? new Set<PropertyType>()
      types.add(definition.type)
      typesByKey.set(definition.key, types)
    }
  return effectiveProperties(
    definitions.filter((d) => (typesByKey.get(d.key)?.size ?? 0) < 2),
    null,
    collectionTypeIds,
  )
}
export function matchesPropertyType(value: unknown, type: PropertyType) {
  if (value === null || value === undefined) return true
  if (type === 'integer')
    return typeof value === 'number' && Number.isSafeInteger(value)
  if (type === 'number')
    return typeof value === 'number' && Number.isFinite(value)
  return typeof value === type
}
export const collectionSettingsInput = z
  .object({
    collectionId: z.uuid(),
    typeIds: z
      .array(z.uuid())
      .max(30)
      .transform((values) => [...new Set(values)]),
    confirmImpact: z.boolean().default(false),
    hashtags: z
      .array(
        z
          .string()
          .trim()
          .toLowerCase()
          .regex(/^[\p{L}\p{N}_]+$/u),
      )
      .max(100)
      .transform((values) => [...new Set(values)]),
    defaultType: propertyTypeInput.nullable().optional(),
    paletteIds: z
      .array(z.uuid())
      .max(100)
      .transform((values) => [...new Set(values)]),
  })
  .strict()
export const propertySaveInput = z
  .object({
    collectionId: z.uuid().nullable().default(null),
    collectionTypeId: z.uuid().nullable().default(null),
    key: propertyKeyInput,
    type: propertyTypeInput,
    confirmImpact: z.boolean().default(false),
  })
  .strict()
  .refine(
    (x) => !(x.collectionId && x.collectionTypeId),
    'Choose one metadata scope.',
  )
