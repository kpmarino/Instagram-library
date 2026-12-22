import { beforeAll, afterAll, it, expect, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { eq } from 'drizzle-orm'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import {
  propertyKeyInput,
  matchesPropertyType,
} from '../src/domain/metadata/properties'
import {
  mutateMetadataSettings,
  readMetadataSettings,
} from '../src/services/metadata/properties.server'
import { workspaceMutation } from '../src/services/workspace/workspace.server'
import {
  moveItem,
  manageCollection,
} from '../src/services/library/collections.server'
import { handleLibrary } from '../src/services/auth/library-http.server'
import { hashPassword } from '../src/services/auth/password.server'

const pg = new PGlite({ extensions: { vector } })
const db = drizzle(pg, { schema })
const database = db as unknown as ReturnType<typeof getDb>
let nailsType = ''
const save = (action: string, input: unknown) =>
  mutateMetadataSettings(database, action, input, 'test-owner')
const define = (
  collectionId: string | null,
  key: string,
  type: string,
  confirmImpact = false,
) => save('metadata-property-save', { collectionId, key, type, confirmImpact })
async function collection(name: string) {
  return (await db.insert(schema.collections).values({ name }).returning())[0]
}
async function post(
  name: string,
  collectionId: string | null,
  values: Record<string, unknown>,
) {
  const [item] = await db
    .insert(schema.savedItems)
    .values({
      source: 'web',
      originalUrl: `https://example.com/${name}`,
      canonicalUrl: `https://example.com/${name}`,
      metadataOverrides: values,
      title: 'Preserve title',
      notes: 'Preserve notes',
    })
    .returning()
  if (collectionId)
    await db
      .insert(schema.itemCollections)
      .values({ collectionId, itemId: item.id })
  return (
    await db
      .select()
      .from(schema.savedItems)
      .where(eq(schema.savedItems.id, item.id))
  )[0]
}
beforeAll(async () => {
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  nailsType = (
    await db
      .select()
      .from(schema.collectionTypes)
      .where(eq(schema.collectionTypes.name, 'Nails'))
  )[0].id
}, 30000)
afterAll(() => pg.close())

it('rejects reserved keys and uses strict, lossless type checks', () => {
  for (const key of [
    'caption',
    'Creator',
    'constructor',
    '__proto__',
    'prototype',
    'x.y',
  ])
    expect(propertyKeyInput.safeParse(key).success).toBe(false)
  expect(matchesPropertyType('2', 'integer')).toBe(false)
  expect(matchesPropertyType(2.5, 'integer')).toBe(false)
  expect(matchesPropertyType(Number.MAX_SAFE_INTEGER + 1, 'integer')).toBe(
    false,
  )
  expect(matchesPropertyType(Infinity, 'number')).toBe(false)
  expect(matchesPropertyType(false, 'boolean')).toBe(true)
  expect(matchesPropertyType(null, 'integer')).toBe(true)
})
it('resolves scoped defaults and definitions without changing existing property types or values', async () => {
  const c = await collection('Defaults')
  expect(
    (await readMetadataSettings(database, c.id)).effectiveDefaultType,
  ).toBe('string')
  await define(null, 'Technique', 'string')
  await save('metadata-default-save', { type: 'integer' })
  const inherited = await readMetadataSettings(database, c.id)
  expect(inherited.effectiveDefaultType).toBe('integer')
  expect(inherited.definitions.find((x) => x.key === 'Technique')?.type).toBe(
    'string',
  )
  await save('collection-settings-save', {
    collectionId: c.id,
    typeIds: [nailsType, nailsType],
    hashtags: ['NAILS', 'gel'],
    defaultType: 'boolean',
    paletteIds: [],
  })
  const overridden = await readMetadataSettings(database, c.id)
  expect(overridden.effectiveDefaultType).toBe('boolean')
  expect(overridden.typeIds).toEqual([nailsType])
  expect(overridden.collection?.hashtags).toEqual(['nails', 'gel'])
  await define(c.id, 'Technique', 'integer')
  expect(
    (await readMetadataSettings(database, c.id)).definitions.find(
      (x) => x.key === 'Technique',
    )?.collectionId,
  ).toBe(c.id)
  expect(
    (await readMetadataSettings(database, null)).definitions.find(
      (x) => x.key === 'Technique',
    )?.type,
  ).toBe('string')
  await save('collection-settings-save', {
    collectionId: c.id,
    typeIds: [],
    hashtags: [],
    defaultType: null,
    paletteIds: [],
  })
  expect(
    (await readMetadataSettings(database, c.id)).effectiveDefaultType,
  ).toBe('integer')
})
it('blocks incompatible changes atomically, including legacy source metadata and trashed posts', async () => {
  const c = await collection('Blocked')
  const item = await post('blocked', c.id, { Coats: 'two', untouched: 'keep' })
  await db
    .update(schema.savedItems)
    .set({ deletedAt: new Date() })
    .where(eq(schema.savedItems.id, item.id))
  await expect(define(c.id, 'Coats', 'integer', true)).rejects.toThrow(
    'Type change blocked: 1 post has incompatible values',
  )
  expect(
    (await readMetadataSettings(database, c.id)).definitions.some(
      (x) => x.key === 'Coats',
    ),
  ).toBe(false)
  const [after] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, item.id))
  expect(after.metadataOverrides).toEqual(item.metadataOverrides)
  const source = await post('legacy-source', c.id, {})
  await db.insert(schema.itemMetadata).values({
    itemId: source.id,
    key: 'Legacy',
    value: 'red',
    provenance: 'user',
  })
  await expect(define(c.id, 'Legacy', 'integer', true)).rejects.toThrow(
    'Type change blocked',
  )
})
it('requires impact confirmation for compatible values and preserves source and owner data', async () => {
  const c = await collection('Impact')
  const item = await post('impact', c.id, { Coats: 2, other: true })
  const result = await define(c.id, 'Coats', 'integer')
  expect(result).toMatchObject({ requiresConfirmation: true, affected: 1 })
  expect(
    (await readMetadataSettings(database, c.id)).definitions.some(
      (x) => x.key === 'Coats',
    ),
  ).toBe(false)
  expect(await define(c.id, 'Coats', 'integer', true)).toEqual({ saved: true })
  const [after] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, item.id))
  expect(after).toEqual(item)
})
it('bulk metadata validation rejects the entire edit and still allows fixing incompatible values', async () => {
  const c = await collection('Edits')
  await define(c.id, 'Coats', 'integer')
  await expect(
    save('metadata-property-inherit', { collectionId: c.id, key: 'Coats' }),
  ).rejects.toThrow('No inherited definition exists')
  const a = await post('edit-a', c.id, { Coats: 2, other: 'keep' })
  const b = await post('edit-b', c.id, { Coats: 3, other: 'keep' })
  await expect(
    workspaceMutation(
      database,
      'items-bulk',
      {
        ids: [a.id, b.id],
        kind: 'edit',
        patch: { title: 'Must not save', metadata: { Coats: 'bad' } },
      },
      'owner',
    ),
  ).rejects.toThrow('Coats must be integer')
  for (const id of [a.id, b.id]) {
    const [actual] = await db
      .select()
      .from(schema.savedItems)
      .where(eq(schema.savedItems.id, id))
    expect(actual.title).toBe('Preserve title')
    expect(actual.metadataOverrides).toEqual(
      id === a.id ? a.metadataOverrides : b.metadataOverrides,
    )
  }
  await workspaceMutation(
    database,
    'items-bulk',
    { ids: [a.id], kind: 'edit', patch: { metadata: { Coats: 4 } } },
    'owner',
  )
  const [fixed] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, a.id))
  expect(fixed.metadataOverrides).toEqual({ Coats: 4, other: 'keep' })
})
it('prevents moves or inheritance resets from introducing incompatible values', async () => {
  const c = await collection('Move target')
  await define(c.id, 'Count', 'integer')
  const item = await post('move-invalid', null, { Count: 'many' })
  await expect(
    moveItem(database, { id: item.id, collectionId: c.id }),
  ).rejects.toThrow('Count must be integer')
  expect(
    await db
      .select()
      .from(schema.itemCollections)
      .where(eq(schema.itemCollections.itemId, item.id)),
  ).toEqual([])
  const source = await collection('Whole collection source')
  await db
    .insert(schema.itemCollections)
    .values({ itemId: item.id, collectionId: source.id })
  const valid = await post('move-valid', source.id, { Count: 2 })
  await expect(
    manageCollection(database, 'manage-collection', {
      kind: 'move',
      id: source.id,
      destinationId: c.id,
    }),
  ).rejects.toThrow('Count must be integer')
  const preserved = await db
    .select()
    .from(schema.itemCollections)
    .where(eq(schema.itemCollections.collectionId, source.id))
  expect(preserved.map((x) => x.itemId).sort()).toEqual(
    [item.id, valid.id].sort(),
  )
  const scoped = await collection('Inheritance reset')
  await define(null, 'Resettable', 'string')
  await define(scoped.id, 'Resettable', 'integer')
  await post('reset-invalid', scoped.id, { Resettable: 3 })
  await expect(
    save('metadata-property-inherit', {
      collectionId: scoped.id,
      key: 'Resettable',
      confirmImpact: true,
    }),
  ).rejects.toThrow('Type change blocked')
  expect(
    (await readMetadataSettings(database, scoped.id)).definitions.find(
      (x) => x.key === 'Resettable',
    )?.type,
  ).toBe('integer')
})
it('validates palette associations and cascades collection settings without deleting posts', async () => {
  const c = await collection('Palettes')
  const [palette] = await db
    .insert(schema.colorSets)
    .values({ name: 'Fixture palette' })
    .returning()
  const item = await post('retained', c.id, {})
  await save('collection-settings-save', {
    collectionId: c.id,
    typeIds: [nailsType],
    hashtags: ['gel'],
    defaultType: null,
    paletteIds: [palette.id],
  })
  expect((await readMetadataSettings(database, c.id)).paletteIds).toEqual([
    palette.id,
  ])
  await expect(
    save('collection-settings-save', {
      collectionId: c.id,
      typeIds: [],
      hashtags: [],
      defaultType: null,
      paletteIds: ['00000000-0000-4000-8000-000000000000'],
    }),
  ).rejects.toThrow('palette no longer exists')
  expect((await readMetadataSettings(database, c.id)).typeIds).toEqual([
    nailsType,
  ])
  await db
    .update(schema.colorSets)
    .set({ deletedAt: new Date() })
    .where(eq(schema.colorSets.id, palette.id))
  const archivedView = await readMetadataSettings(database, c.id)
  expect(
    archivedView.palettes.find((x) => x.id === palette.id)?.name,
  ).toContain('(in Trash)')
  await save('collection-settings-save', {
    collectionId: c.id,
    typeIds: [nailsType],
    hashtags: ['gel'],
    defaultType: null,
    paletteIds: [palette.id],
  })
  expect((await readMetadataSettings(database, c.id)).paletteIds).toEqual([
    palette.id,
  ])
  const other = await collection('New association')
  await expect(
    save('collection-settings-save', {
      collectionId: other.id,
      typeIds: [],
      hashtags: [],
      defaultType: null,
      paletteIds: [palette.id],
    }),
  ).rejects.toThrow('palette no longer exists')
  await define(c.id, 'Local', 'string')
  await db.delete(schema.collections).where(eq(schema.collections.id, c.id))
  expect(
    await db
      .select()
      .from(schema.collectionPalettes)
      .where(eq(schema.collectionPalettes.collectionId, c.id)),
  ).toEqual([])
  expect(
    await db
      .select()
      .from(schema.metadataProperties)
      .where(eq(schema.metadataProperties.collectionId, c.id)),
  ).toEqual([])
  const [retained] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, item.id))
  expect(retained).toEqual({ ...item, updatedAt: retained.updatedAt })
  expect(retained.updatedAt.getTime()).toBeGreaterThanOrEqual(
    item.updatedAt.getTime(),
  )
})
it('requires owner authentication, same origin and enabled editing for settings mutations', async () => {
  const hash = hashPassword('fixture-password')
  const handle = (request: Request) =>
    handleLibrary(request, () => database, hash)
  const request = (
    body?: unknown,
    cookie = '',
    origin = 'https://library.example',
  ) =>
    new Request('https://library.example/api/library?view=metadata-settings', {
      method: body ? 'POST' : 'GET',
      headers: {
        cookie,
        ...(body ? { origin, 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  expect((await handle(request())).status).toBe(401)
  const login = await handle(
    request({ action: 'login', password: 'fixture-password' }),
  )
  const cookie = login.headers.get('set-cookie')!.split(';')[0]
  const body = { action: 'metadata-default-save', input: { type: 'string' } }
  expect((await handle(request(body))).status).toBe(401)
  expect(
    (await handle(request(body, cookie, 'https://evil.example'))).status,
  ).toBe(403)
  vi.stubEnv('LIBRARY_FEATURE_EDITING', 'false')
  try {
    expect((await handle(request(body, cookie))).status).toBe(403)
  } finally {
    vi.unstubAllEnvs()
  }
  expect((await handle(request(undefined, cookie))).status).toBe(200)
})

it('shares global collection types and inherits their own metadata with collection overrides', async () => {
  await save('collection-type-save', { name: 'Recipe references' })
  const [type] = await db
    .select()
    .from(schema.collectionTypes)
    .where(eq(schema.collectionTypes.name, 'Recipe references'))
  await expect(
    save('collection-type-save', { name: 'recipe REFERENCES' }),
  ).rejects.toThrow('already exists')
  await save('metadata-property-save', {
    collectionTypeId: type.id,
    key: 'Cuisine',
    type: 'string',
  })
  const c = await collection('Recipes with shared metadata')
  await save('collection-settings-save', {
    collectionId: c.id,
    typeIds: [type.id],
    hashtags: [],
    paletteIds: [],
  })
  let view = await readMetadataSettings(database, c.id)
  expect(view.definitions.find((d) => d.key === 'Cuisine')).toMatchObject({
    collectionTypeId: type.id,
    type: 'string',
  })
  await define(c.id, 'Cuisine', 'boolean')
  view = await readMetadataSettings(database, c.id)
  expect(view.definitions.find((d) => d.key === 'Cuisine')).toMatchObject({
    collectionId: c.id,
    type: 'boolean',
  })
  await save('metadata-property-inherit', {
    collectionId: c.id,
    key: 'Cuisine',
  })
  expect(
    (await readMetadataSettings(database, c.id)).definitions.find(
      (d) => d.key === 'Cuisine',
    )?.collectionTypeId,
  ).toBe(type.id)
  await save('collection-type-save', { id: type.id, name: 'Food references' })
  expect(
    (await readMetadataSettings(database, c.id)).collectionTypes.find(
      (t) => t.id === type.id,
    )?.name,
  ).toBe('Food references')
  expect(
    (await readMetadataSettings(database, null, type.id)).definitions.find(
      (d) => d.key === 'Cuisine',
    )?.type,
  ).toBe('string')
})
it('blocks ambiguous type inheritance and assignments incompatible with captured metadata', async () => {
  await save('collection-type-save', { name: 'Numeric detail' })
  await save('collection-type-save', { name: 'Text detail' })
  const types = await db.select().from(schema.collectionTypes)
  const numeric = types.find((t) => t.name === 'Numeric detail')!,
    text = types.find((t) => t.name === 'Text detail')!
  await save('metadata-property-save', {
    collectionTypeId: numeric.id,
    key: 'Detail',
    type: 'integer',
  })
  await save('metadata-property-save', {
    collectionTypeId: text.id,
    key: 'Detail',
    type: 'string',
  })
  const c = await collection('Type conflicts')
  const settings = {
    collectionId: c.id,
    typeIds: [numeric.id, text.id],
    hashtags: [],
    paletteIds: [],
  }
  await expect(save('collection-settings-save', settings)).rejects.toThrow(
    'Conflicting types for Detail',
  )
  expect((await readMetadataSettings(database, c.id)).typeIds).toEqual([])
  const item = await post('captured-detail', c.id, {
    Detail: 'Captured value',
    preserved: true,
  })
  await expect(
    save('collection-settings-save', {
      ...settings,
      typeIds: [numeric.id],
      confirmImpact: true,
    }),
  ).rejects.toThrow('Type change blocked')
  expect((await readMetadataSettings(database, c.id)).typeIds).toEqual([])
  await define(c.id, 'Detail', 'string', true)
  await save('collection-settings-save', settings)
  expect(
    (await readMetadataSettings(database, c.id)).definitions.find(
      (d) => d.key === 'Detail',
    )?.collectionId,
  ).toBe(c.id)
  const [retained] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, item.id))
  expect(retained.metadataOverrides).toEqual(item.metadataOverrides)
})
it('confirms assignment impact and protects type updates across all assigned collections', async () => {
  await save('collection-type-save', { name: 'Shared count' })
  const [type] = await db
    .select()
    .from(schema.collectionTypes)
    .where(eq(schema.collectionTypes.name, 'Shared count'))
  await save('metadata-property-save', {
    collectionTypeId: type.id,
    key: 'Shared count',
    type: 'integer',
  })
  const c = await collection('Type impact')
  const item = await post('typed-count', c.id, { 'Shared count': 2 })
  const settings = {
    collectionId: c.id,
    typeIds: [type.id],
    hashtags: [],
    paletteIds: [],
  }
  expect(await save('collection-settings-save', settings)).toMatchObject({
    requiresConfirmation: true,
    affected: 1,
  })
  expect((await readMetadataSettings(database, c.id)).typeIds).toEqual([])
  await save('collection-settings-save', { ...settings, confirmImpact: true })
  await expect(
    save('metadata-property-save', {
      collectionTypeId: type.id,
      key: 'Shared count',
      type: 'string',
      confirmImpact: true,
    }),
  ).rejects.toThrow('Type change blocked')
  expect(
    (await readMetadataSettings(database, c.id)).definitions.find(
      (d) => d.key === 'Shared count',
    )?.type,
  ).toBe('integer')
  const [retained] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, item.id))
  expect(retained.metadataOverrides).toEqual(item.metadataOverrides)
})
