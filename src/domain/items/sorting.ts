import { z } from 'zod'
export const itemSortOptions = [
  { value: 'saved-desc', label: 'Saved · newest first' },
  { value: 'saved-asc', label: 'Saved · oldest first' },
  { value: 'updated-desc', label: 'Updated · newest first' },
  { value: 'updated-asc', label: 'Updated · oldest first' },
  { value: 'title-asc', label: 'Title · A–Z' },
  { value: 'title-desc', label: 'Title · Z–A' },
  { value: 'author-asc', label: 'Author · A–Z' },
  { value: 'author-desc', label: 'Author · Z–A' },
] as const
export const itemSortInput = z.enum(itemSortOptions.map((x) => x.value))
export type ItemSort = z.infer<typeof itemSortInput>
