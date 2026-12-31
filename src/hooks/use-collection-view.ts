import { useEffect, useState } from 'react'
import {
  collectionViewsKey,
  defaultCollectionView,
  parseCollectionViews,
  type CollectionView,
  type CollectionViews,
} from '@/domain/items/collection-view'

export function useCollectionView(collection: string) {
  const [views, setViews] = useState<CollectionViews>({})
  const [ready, setReady] = useState(false)
  useEffect(() => {
    try {
      setViews(parseCollectionViews(localStorage.getItem(collectionViewsKey)))
    } catch {
      /* Browsing still works when browser storage is unavailable. */
    }
    setReady(true)
  }, [])
  useEffect(() => {
    if (!ready) return
    try {
      localStorage.setItem(collectionViewsKey, JSON.stringify(views))
    } catch {
      /* Keep preferences in memory for this visit. */
    }
  }, [views, ready])
  const view = views[collection] ?? defaultCollectionView
  function setView(
    patch:
      | Partial<CollectionView>
      | ((view: CollectionView) => Partial<CollectionView>),
  ) {
    setViews((current) => ({
      ...current,
      [collection]: {
        ...(current[collection] ?? defaultCollectionView),
        ...(typeof patch === 'function'
          ? patch(current[collection] ?? defaultCollectionView)
          : patch),
      },
    }))
  }
  return { ...view, setView }
}
