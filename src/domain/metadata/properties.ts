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
  key: string
  type: PropertyType
}
export function effectiveProperties(
  definitions: PropertyDefinition[],
  collectionId: string | null,
) {
  const result = new Map<string, PropertyDefinition>()
  for (const definition of definitions)
    if (definition.collectionId === null) result.set(definition.key, definition)
  if (collectionId)
    for (const definition of definitions)
      if (definition.collectionId === collectionId)
        result.set(definition.key, definition)
  return [...result.values()].sort((a, b) => a.key.localeCompare(b.key))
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
    types: labelsInput,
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
    defaultType: propertyTypeInput.nullable(),
    paletteIds: z
      .array(z.uuid())
      .max(100)
      .transform((values) => [...new Set(values)]),
  })
  .strict()
export const propertySaveInput = z
  .object({
    collectionId: z.uuid().nullable(),
    key: propertyKeyInput,
    type: propertyTypeInput,
    confirmImpact: z.boolean().default(false),
  })
  .strict()
