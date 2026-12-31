import { z } from 'zod'

export const itemGroupOptions = [
  { value: 'none', label: 'Group by · None' },
  { value: 'author', label: 'Group by · Author' },
  { value: 'month', label: 'Group by · Post month' },
  { value: 'status', label: 'Group by · Status' },
  { value: 'media', label: 'Group by · Media type' },
  { value: 'archive', label: 'Group by · Archive status' },
  { value: 'hashtag', label: 'Group by · First hashtag' },
] as const
export const itemGroupInput = z.enum(itemGroupOptions.map((x) => x.value))
export type ItemGroup = z.infer<typeof itemGroupInput>
const dateInput = z.union([
  z.literal(''),
  z.iso.date().refine((x) => !x.startsWith('0000')),
])
export const postDateRangeInput = z
  .object({
    from: dateInput.default(''),
    to: dateInput.default(''),
  })
  .strict()
  .refine((x) => !x.from || !x.to || x.from <= x.to, {
    message: 'End date must be on or after the start date.',
  })
export type PostDateRange = z.infer<typeof postDateRangeInput>
export type ItemGroupCount = { key: string | null; count: number }
export function itemGroupLabel(group: ItemGroup, key: string | null) {
  if (key === null)
    return (
      (
        {
          author: 'Unknown author',
          month: 'Unknown post date',
          hashtag: 'No hashtags',
        } as Record<string, string>
      )[group] ?? 'Unknown'
    )
  if (group === 'author') return `@${key}`
  if (group === 'hashtag') return `#${key}`
  if (group === 'month' && !/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(key))
    return 'Unknown post date'
  if (group === 'month')
    return new Intl.DateTimeFormat('en', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${key}-01T00:00:00Z`))
  if (group === 'media')
    return (
      { video: 'Video', 'non-video': 'Non-video', unknown: 'Unknown type' }[
        key
      ] ?? key
    )
  return key.charAt(0).toUpperCase() + key.slice(1)
}
// Preserve server group order and the selected item sort inside each group.
export function groupLibraryItems<T extends { groupKey?: string | null }>(
  items: T[],
) {
  const groups = new Map<string | null, T[]>()
  for (const item of items) {
    const key = item.groupKey ?? null
    const entries = groups.get(key) ?? []
    entries.push(item)
    groups.set(key, entries)
  }
  return Array.from(groups, ([key, items]) => ({ key, items }))
}
