import { eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import { collections, itemCollections, savedItems } from '../../db/schema'
import type { getDb } from '../../db/client.server'
import { saveItem } from '../ingestion/save-item'

export class LibraryInputError extends Error {}
export const collectionIdInput = z.uuid().nullable()
export async function createCollection(
  db: ReturnType<typeof getDb>,
  raw: unknown,
) {
  const { name } = z
    .object({ name: z.string().trim().min(1).max(80) })
    .strict()
    .parse(raw)
  return db.transaction(async (tx) => {
    // Serialize application-created names, including case-insensitive collisions.
    await tx.execute(sql`select pg_advisory_xact_lock(741921)`)
    const [existing] = await tx
      .select()
      .from(collections)
      .where(sql`lower(${collections.name}) = lower(${name})`)
      .limit(1)
    if (existing)
      throw new LibraryInputError('A collection with this name already exists.')
    const [created] = await tx.insert(collections).values({ name }).returning()
    return created
  })
}
export async function moveItem(db: ReturnType<typeof getDb>, raw: unknown) {
  const { id, collectionId } = z
    .object({ id: z.uuid(), collectionId: collectionIdInput })
    .strict()
    .parse(raw)
  return db.transaction(async (tx) => {
    const [item] = await tx
      .select({ id: savedItems.id })
      .from(savedItems)
      .where(eq(savedItems.id, id))
      .for('update')
    if (!item) throw new LibraryInputError('Link no longer exists.')
    if (collectionId) {
      const [target] = await tx
        .select()
        .from(collections)
        .where(eq(collections.id, collectionId))
        .for('key share')
      if (!target) throw new LibraryInputError('Collection no longer exists.')
    }
    await tx.delete(itemCollections).where(eq(itemCollections.itemId, id))
    if (collectionId)
      await tx.insert(itemCollections).values({ itemId: id, collectionId })
  })
}
export async function saveToCollection(
  db: ReturnType<typeof getDb>,
  input: { url: string },
  collectionId: string | null,
) {
  return db.transaction(async (tx) => {
    if (collectionId) {
      const [target] = await tx
        .select()
        .from(collections)
        .where(eq(collections.id, collectionId))
        .for('key share')
      if (!target) throw new LibraryInputError('Collection no longer exists.')
    }
    const result = await saveItem(tx, input)
    // Canonical duplicates retain all existing metadata and collection memberships.
    if (result.created && collectionId)
      await tx
        .insert(itemCollections)
        .values({ itemId: result.item.id, collectionId })
    return result
  })
}
