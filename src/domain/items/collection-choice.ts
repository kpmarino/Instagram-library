export type CollectionIdentity = { id: string; name: string }
export const unfiledCollection: CollectionIdentity = { id: '', name: 'Unfiled' }

// A saved name takes precedence over the synthetic no-membership label.
export function resolveCollectionChoice(
  text: string,
  collections: readonly CollectionIdentity[],
) {
  const name = text.trim().toLowerCase()
  if (!name) return unfiledCollection
  return (
    collections.find(
      (collection) => collection.id && collection.name.toLowerCase() === name,
    ) ??
    (name === unfiledCollection.name.toLowerCase()
      ? unfiledCollection
      : undefined)
  )
}
