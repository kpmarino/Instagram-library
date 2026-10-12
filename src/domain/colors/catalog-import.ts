import { z } from 'zod'
export const catalogOptions = z
  .object({
    pacingEnabled: z.boolean().default(true),
    imageSource: z.enum(['listing', 'detail']).default('listing'),
    imageIndices: z
      .array(z.number().int().min(1).max(20))
      .min(1)
      .max(20)
      .default([1])
      .transform((xs) => [...new Set(xs)]),
    allCollections: z.boolean().default(true),
    overrides: z
      .array(
        z
          .object({
            productUrl: z.url().max(2000),
            imageIndices: z
              .array(z.number().int().min(1).max(20))
              .min(1)
              .max(20),
          })
          .strict(),
      )
      .max(100)
      .default([]),
  })
  .strict()
export type CatalogOptions = z.infer<typeof catalogOptions>
export type CatalogTaskPayload = {
  setId: string
  name: string
  productUrl?: string
  images?: string[]
  color?: string | null
  discoverCollections?: boolean
}
export function imageNumbers(raw: string) {
  return catalogOptions.shape.imageIndices.parse(
    raw.split(',').map((x) => Number(x.trim())),
  )
}
