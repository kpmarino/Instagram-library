import { LibraryInputError } from '../../domain/items/errors'
import {
  lockMetadata,
  validateItemMetadata,
  validateMetadataChanges,
} from '../metadata/properties.server'
import { eq, sql, and } from 'drizzle-orm'
import { z } from 'zod'
import {
  collections,
  itemCollections,
  savedItems,
  captureJobs,
  captureQueue,
} from '../../db/schema'
import type { getDb } from '../../db/client.server'
import { saveItem } from '../ingestion/save-item'

export { LibraryInputError } from '../../domain/items/errors'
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
    await lockMetadata(tx)
    const [item] = await tx
      .select({
        id: savedItems.id,
        metadataOverrides: savedItems.metadataOverrides,
      })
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
    await validateItemMetadata(
      tx,
      id,
      item.metadataOverrides,
      collectionId ? [collectionId] : [],
    )
    await tx.delete(itemCollections).where(eq(itemCollections.itemId, id))
    if (collectionId)
      await tx.insert(itemCollections).values({ itemId: id, collectionId })
  })
}
export async function saveToCollection(
  db: Pick<ReturnType<typeof getDb>, 'transaction'>,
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

export async function manageCollection(
  db: ReturnType<typeof getDb>,
  action: string,
  raw: unknown,
) {
  const input = z
    .discriminatedUnion('kind', [
      z
        .object({
          kind: z.literal('rename'),
          id: z.uuid(),
          name: z.string().trim().min(1).max(80),
        })
        .strict(),
      z
        .object({ kind: z.literal('pin'), id: z.uuid(), pinned: z.boolean() })
        .strict(),
      z.object({ kind: z.literal('delete'), id: z.uuid() }).strict(),
      z
        .object({
          kind: z.literal('move'),
          id: z.uuid(),
          destinationId: z.uuid().nullable(),
        })
        .strict(),
    ])
    .parse(raw)
  if (action !== 'manage-collection')
    throw new LibraryInputError('Unknown collection action.')
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(741922)`)
    await tx.execute(sql`select pg_advisory_xact_lock(741921)`)
    await lockMetadata(tx)
    const [folder] = await tx
      .select()
      .from(collections)
      .where(eq(collections.id, input.id))
      .for('key share')
    if (!folder) throw new LibraryInputError('Collection no longer exists.')
    if (input.kind === 'rename') {
      const [duplicate] = await tx
        .select()
        .from(collections)
        .where(
          sql`lower(${collections.name}) = lower(${input.name}) and ${collections.id} <> ${input.id}::uuid`,
        )
        .limit(1)
      if (duplicate)
        throw new LibraryInputError(
          'A collection with this name already exists.',
        )
      await tx
        .update(collections)
        .set({ name: input.name })
        .where(eq(collections.id, input.id))
    } else if (input.kind === 'pin')
      await tx
        .update(collections)
        .set({ pinned: input.pinned })
        .where(eq(collections.id, input.id))
    else if (input.kind === 'delete') {
      const jobs = await tx
        .select()
        .from(captureJobs)
        .where(
          and(
            eq(captureJobs.scope, input.id),
            sql`${captureJobs.status} IN ('queued','active')`,
          ),
        )
        .for('update')
      const active = jobs.find((j) => j.status === 'active')
      if (active) {
        await tx.insert(captureQueue).values({ id: 1 }).onConflictDoNothing()
        await tx
          .update(captureQueue)
          .set({
            nextCollectionAt: new Date(
              Date.now() +
                (active.pacingEnabled ? active.cooldownMinutes : 0) * 60000,
            ),
          })
          .where(eq(captureQueue.id, 1))
      }
      await tx
        .update(captureJobs)
        .set({ status: 'cancelled', finishedAt: new Date() })
        .where(
          and(
            eq(captureJobs.scope, input.id),
            sql`${captureJobs.status} IN ('queued','active')`,
          ),
        )
      // The collection FK cascades membership rows only, never saved items/assets.
      await tx.delete(collections).where(eq(collections.id, input.id))
    } else {
      if (input.destinationId === input.id)
        throw new LibraryInputError('Choose a different destination.')
      if (input.destinationId) {
        const [target] = await tx
          .select()
          .from(collections)
          .where(eq(collections.id, input.destinationId))
          .for('key share')
        if (!target)
          throw new LibraryInputError(
            'Destination collection no longer exists.',
          )
      }
      // Replace filing for each member; stable lock order also matches item moves.
      const members = await tx
        .select({
          id: savedItems.id,
          metadataOverrides: savedItems.metadataOverrides,
        })
        .from(savedItems)
        .where(
          sql`exists(select 1 from item_collections where item_id = ${savedItems.id} and collection_id = ${input.id}::uuid)`,
        )
        .orderBy(savedItems.id)
        .for('update')
      await validateMetadataChanges(
        tx,
        members.map((item) => ({
          id: item.id,
          values: item.metadataOverrides,
          scopes: input.destinationId ? [input.destinationId] : [],
        })),
      )
      for (const item of members) {
        await tx
          .delete(itemCollections)
          .where(eq(itemCollections.itemId, item.id))
        if (input.destinationId)
          await tx
            .insert(itemCollections)
            .values({ itemId: item.id, collectionId: input.destinationId })
      }
    }
  })
}
