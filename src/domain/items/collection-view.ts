import { z } from 'zod'
import { itemGroupInput } from './browsing'
import { itemSortInput } from './sorting'

export const collectionViewsKey = 'personal-library:collection-views:v1'
const viewInput = z.object({ groupBy: itemGroupInput, sort: itemSortInput })
export type CollectionView = z.infer<typeof viewInput>
export type CollectionViews = Record<string, CollectionView>
export const defaultCollectionView: CollectionView = {
  groupBy: 'none',
  sort: 'saved-desc',
}
export function parseCollectionViews(raw: string | null): CollectionViews {
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return {}
    return Object.fromEntries(
      Object.entries(parsed).flatMap(([scope, view]) => {
        if (
          scope !== 'all' &&
          scope !== 'unfiled' &&
          !z.uuid().safeParse(scope).success
        )
          return []
        const result = viewInput.safeParse(view)
        return result.success ? [[scope, result.data]] : []
      }),
    )
  } catch {
    return {}
  }
}

export function instagramAuthorProfile(
  author: string | null | undefined,
  sourceUrl: string,
) {
  const handle = author?.trim().replace(/^@/, '')
  if (!handle || !/^[A-Za-z0-9_][A-Za-z0-9._]{0,29}$/.test(handle)) return null
  try {
    if (
      !['instagram.com', 'www.instagram.com'].includes(
        new URL(sourceUrl).hostname,
      )
    )
      return null
    return `https://www.instagram.com/${handle}/`
  } catch {
    return null
  }
}
