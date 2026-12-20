import { beforeAll, afterAll, it, expect, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { eq } from 'drizzle-orm'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import {
  workspaceMutation,
  workspaceView,
  normalizeTags,
} from '../src/services/workspace/workspace.server'
import { listItems } from '../src/services/library/items.server'
import { saveItem } from '../src/services/ingestion/save-item'
import {
  parseColor,
  hexColor,
  colorValues,
  lab,
  colorDistance,
  extractPalette,
  contrast,
} from '../src/domain/colors/color'
import { parseSwatchList } from '../src/domain/colors/catalog'
import { preferencesInput } from '../src/domain/settings/preferences'
import { analyzeImage, aiPolicyInput } from '../src/services/ai/gateway.server'
import { handleLibrary } from '../src/services/auth/library-http.server'
import { hashPassword } from '../src/services/auth/password.server'
const pg = new PGlite({ extensions: { vector } }),
  db = drizzle(pg, { schema }),
  database = db as unknown as ReturnType<typeof getDb>
const actor = 'a'.repeat(64)
let id: string, id2: string, assetId: string, collectionId: string
beforeAll(async () => {
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  const result = await saveItem(database, {
    url: 'https://www.instagram.com/p/COLOR/',
    title: 'Owner title',
    notes: 'Keep these',
  })
  id = result.item.id
  id2 = (
    await saveItem(database, { url: 'https://www.instagram.com/p/SECOND/' })
  ).item.id
  await db
    .update(schema.savedItems)
    .set({
      caption: 'Original #source',
      creator: 'original',
      sourceMetadata: { captured: 'original' },
    })
    .where(eq(schema.savedItems.id, id))
  const [asset] = await db
    .insert(schema.archivedAssets)
    .values({
      itemId: id,
      bucket: 'private',
      objectKey: 'asset',
      role: 'original',
      mimeType: 'image/png',
      sha256: 'b'.repeat(64),
      byteSize: 10,
    })
    .returning()
  assetId = asset.id
  const [collection] = await db
    .insert(schema.collections)
    .values({ name: 'Nails' })
    .returning()
  collectionId = collection.id
  await db
    .insert(schema.ownerSessions)
    .values({ tokenHash: actor, expiresAt: new Date(Date.now() + 3600000) })
}, 30000)
afterAll(() => pg.close())
it('converts bounded sRGB, HSV and unprofiled CMYK with known reference values', () => {
  expect(parseColor('#f00')).toEqual([255, 0, 0])
  expect(parseColor('hsv(120,100%,100%)')).toEqual([0, 255, 0])
  expect(parseColor('cmyk(0%,100%,100%,0%)')).toEqual([255, 0, 0])
  expect(parseColor('cmyk(0,0,0,100)')).toEqual([0, 0, 0])
  expect(hexColor(parseColor('rgb(10,20,30)'))).toBe('#0A141E')
  expect(colorValues([0, 0, 0]).cmyk).toContain('100%')
  expect(lab([255, 255, 255])[0]).toBeCloseTo(100, 2)
  expect(colorDistance([255, 0, 0], [255, 0, 0])).toBe(0)
  for (const x of [
    'rgb(,1,1)',
    'rgb(256,0,0)',
    'hsv(0,101,20)',
    'cmyk(1,2,3)',
    'javascript:alert(1)',
  ])
    expect(() => parseColor(x)).toThrow()
})
it('extracts dominant colors from visible pixels and ignores transparency', () => {
  const data = new Uint8ClampedArray([
    255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 255, 0, 0,
  ])
  const p = extractPalette(data)
  expect(p.map((x) => x.hex)).toContain('#FF0000')
  expect(p.find((x) => x.hex === '#FF0000')!.share).toBeCloseTo(2 / 3)
  expect(() => extractPalette(new Uint8ClampedArray([0, 0, 0, 0]))).toThrow()
})
it('parses bulk brand lists and prevents unreadable custom themes', () => {
  expect(
    parseSwatchList(
      'OPI | Test shade | #123456\nMooncat | Test 2 | hsv(240,100%,100%)',
    ),
  ).toHaveLength(2)
  expect(
    parseSwatchList('[{"brand":"D and D","name":"Fixture","color":"#abcdef"}]'),
  ).toHaveLength(1)
  expect(() => parseSwatchList('not a color')).toThrow()
  expect(() =>
    preferencesInput.parse({
      custom: true,
      background: '#FFFFFF',
      text: '#FFFFFE',
    }),
  ).toThrow()
  expect(contrast('#FFFFFF', '#000000')).toBeCloseTo(21)
  expect(preferencesInput.parse({ palette: 'sand' }).mode).toBe('system')
})
it('bulk annotations preserve source provenance, participate in tags/search and survive duplicate ingestion', async () => {
  await workspaceMutation(
    database,
    'items-bulk',
    {
      ids: [id, id2],
      kind: 'edit',
      patch: {
        hashtags: '#Nails #spring #nails',
        tagMode: 'add',
        metadata: { finish: 'shimmer' },
      },
    },
    actor,
  )
  await workspaceMutation(
    database,
    'items-bulk',
    {
      ids: [id],
      kind: 'edit',
      patch: {
        caption: 'Reviewed #edited',
        creator: 'display override',
        favorite: true,
        pinned: true,
        workflow: 'used',
      },
    },
    actor,
  )
  let listing = await listItems(database, '', 0, 'all', 'nails', 'favorites')
  expect(listing.total).toBe(1)
  expect(listing.items[0].id).toBe(id)
  expect(listing.items[0].caption).toBe('Reviewed #edited')
  const [original] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, id))
  expect(original.caption).toBe('Original #source')
  expect(original.creator).toBe('original')
  expect(original.title).toBe('Owner title')
  expect(original.sourceMetadata).toEqual({ captured: 'original' })
  await saveItem(database, {
    url: 'https://www.instagram.com/p/COLOR/',
    title: 'Do not overwrite',
  })
  expect((await listItems(database, 'shimmer', 0)).total).toBe(0)
  expect((await listItems(database, 'nails', 0)).total).toBe(2)
  await workspaceMutation(
    database,
    'items-bulk',
    {
      ids: [id],
      kind: 'edit',
      patch: { hashtags: 'nails', tagMode: 'remove' },
    },
    actor,
  )
  expect((await listItems(database, '', 0, 'all', 'nails')).total).toBe(1)
  expect(normalizeTags('#Nails #nails')).toEqual(['nails'])
})
it('persists related links, enforces one Quick View link, and clears removed links', async () => {
  const url = 'https://www.instagram.com/p/RELATED/'
  const { item } = await saveItem(database, { url })
  const saveLinks = (relatedLinks: unknown) =>
    workspaceMutation(
      database,
      'items-bulk',
      { ids: [item.id], kind: 'edit', patch: { relatedLinks } },
      actor,
    )
  const readItem = async () => (await listItems(database, url, 0)).items[0]
  const website = {
    url: 'https://example.com/',
    label: 'Website',
    showInQuickView: false,
  }
  const store = {
    url: 'https://example.com/shop',
    label: 'Store',
    showInQuickView: true,
  }

  expect((await readItem()).relatedLinks).toEqual([])
  await saveLinks([website, store])
  await saveItem(database, { url, title: 'Duplicate' })
  expect(await readItem()).toMatchObject({
    relatedLinks: [website, store],
    canonicalUrl: url,
  })

  await expect(
    saveLinks([{ ...website, showInQuickView: true }, store]),
  ).rejects.toThrow('Choose at most one link')
  await expect(
    saveLinks([{ ...website, url: 'javascript:alert(1)' }]),
  ).rejects.toThrow('Use a URL')
  expect((await readItem()).relatedLinks).toEqual([website, store])

  await saveLinks([website])
  expect((await readItem()).relatedLinks).toEqual([website])
  await saveLinks([])
  expect((await readItem()).relatedLinks).toEqual([])
  await db.delete(schema.savedItems).where(eq(schema.savedItems.id, item.id))
})
it('moves selected items atomically, pins them first and favorites collections', async () => {
  await workspaceMutation(
    database,
    'items-bulk',
    { ids: [id, id2], kind: 'move', collectionId },
    actor,
  )
  expect((await listItems(database, '', 0, collectionId)).items[0].id).toBe(id)
  await workspaceMutation(
    database,
    'collection-favorite',
    { id: collectionId, favorite: true },
    actor,
  )
  expect((await listItems(database, '', 0)).collections[0].favorite).toBe(true)
  await expect(
    workspaceMutation(
      database,
      'items-bulk',
      {
        ids: [id],
        kind: 'move',
        collectionId: '00000000-0000-4000-8000-000000000001',
      },
      actor,
    ),
  ).rejects.toThrow()
  expect((await db.select().from(schema.itemCollections)).length).toBe(2)
})
it('trash and restore preserve media and support bounded select all', async () => {
  await workspaceMutation(
    database,
    'items-bulk',
    { ids: [id], kind: 'trash' },
    actor,
  )
  expect((await listItems(database, '', 0)).total).toBe(1)
  expect(((await workspaceView(database, 'trash')) as any).items[0].id).toBe(id)
  expect((await db.select().from(schema.archivedAssets)).length).toBe(1)
  await workspaceMutation(
    database,
    'items-bulk',
    { ids: [id], kind: 'restore' },
    actor,
  )
  expect(
    (await listItems(database, '', 0, 'all', '', 'all', true)).selectionIds,
  ).toHaveLength(2)
  await workspaceMutation(
    database,
    'asset-edit',
    { id: assetId, altText: 'Painted nail swatch', workflow: 'done' },
    actor,
  )
  expect((await db.select().from(schema.archivedAssets))[0].workflow).toBe(
    'done',
  )
})
it('bulk swatches deduplicate exact product colors without inventing product data', async () => {
  const input = { rows: parseSwatchList('OPI | Test shade | #123456') }
  expect(
    (
      (await workspaceMutation(
        database,
        'swatches-import',
        input,
        actor,
      )) as any
    ).saved,
  ).toBe(1)
  expect(
    (
      (await workspaceMutation(
        database,
        'swatches-import',
        input,
        actor,
      )) as any
    ).duplicates,
  ).toBe(1)
  await expect(
    workspaceMutation(
      database,
      'swatches-import',
      {
        rows: [
          {
            brand: 'test',
            name: 'bad',
            color: '#ff0000',
            productUrl: 'javascript:alert(1)',
          },
        ],
      },
      actor,
    ),
  ).rejects.toThrow()
  expect(
    ((await workspaceView(database, 'colors')) as any).swatches[0].hex,
  ).toBe('#123456')
})
it('fails closed for AI configuration and rejects anonymous image analysis', async () => {
  const adapter = { provider: 'test', model: 'vision', analyze: vi.fn() }
  const input = {
    actor,
    prompt: 'Describe the selected image',
    assetId,
    task: 'alt-text' as const,
  }
  await expect(analyzeImage(database, adapter, input)).rejects.toThrow(
    'disabled',
  )
  await expect(
    analyzeImage(database, adapter, { ...input, actor: 'c'.repeat(64) }),
  ).rejects.toThrow('session')
  expect(adapter.analyze).not.toHaveBeenCalled()
})
it('reserves AI request, token and cost limits before dispatch and records usage/conversations', async () => {
  const policy = aiPolicyInput.parse({
    enabled: true,
    provider: 'test',
    model: 'vision',
    monthlyRequests: 1,
    monthlyTokens: 200,
    monthlyMicroUsd: 1000,
    maxInputTokens: 100,
    maxOutputTokens: 20,
    inputMicroUsdPerToken: 1,
    outputMicroUsdPerToken: 2,
  })
  await db.insert(schema.appSettings).values({ id: 1, ai: policy })
  const adapter = {
    provider: 'test',
    model: 'vision',
    analyze: vi.fn(async () => ({
      text: 'Pink nail art',
      inputTokens: 50,
      outputTokens: 5,
    })),
  }
  const input = {
    actor,
    prompt: 'Describe',
    assetId,
    task: 'alt-text' as const,
  }
  const first = await analyzeImage(database, adapter, input)
  expect(first.conversationId).toBeTruthy()
  await expect(analyzeImage(database, adapter, input)).rejects.toThrow('limit')
  expect(adapter.analyze).toHaveBeenCalledTimes(1)
  const [ledger] = await db.select().from(schema.aiRequests)
  expect(ledger.actualMicroUsd).toBe(60)
  expect(ledger.status).toBe('completed')
  expect(ledger.prompt).toContain(assetId)
  expect(ledger.response).toBe('Pink nail art')
  expect(ledger.reservedTokens).toBe(120)
})
it('retains worst-case reservation for uncertain provider failure', async () => {
  await db.update(schema.appSettings).set({
    ai: aiPolicyInput.parse({
      enabled: true,
      provider: 'local',
      model: 'vision',
      monthlyRequests: 2,
      monthlyTokens: 500,
      monthlyMicroUsd: 1000,
      maxInputTokens: 100,
      maxOutputTokens: 20,
      inputMicroUsdPerToken: 1,
      outputMicroUsdPerToken: 1,
    }),
  })
  const adapter = {
    provider: 'local',
    model: 'vision',
    analyze: vi.fn(async () => {
      throw new Error('timeout')
    }),
  }
  await expect(
    analyzeImage(database, adapter, {
      actor,
      prompt: 'Analyze',
      assetId,
      task: 'colors',
    }),
  ).rejects.toThrow('reserved usage retained')
  const rows = await db.select().from(schema.aiRequests)
  expect(rows[1].status).toBe('failed')
  expect(rows[1].actualMicroUsd).toBeNull()
  expect(rows[1].reservedMicroUsd).toBe(120)
})
it('logs failed login and protects settings/admin/AI endpoints with session and origin checks', async () => {
  const hash = hashPassword('fixture-password'),
    origin = 'https://library.example'
  const handle = (body?: unknown, path = '') =>
    handleLibrary(
      new Request(origin + '/api/library' + path, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'content-type': 'application/json', origin } : {},
        body: body ? JSON.stringify(body) : undefined,
      }),
      () => database,
      hash,
    )
  expect((await handle({ action: 'login', password: 'wrong' })).status).toBe(
    401,
  )
  expect((await handle(undefined, '?view=admin')).status).toBe(401)
  expect((await handle({ action: 'ai-analyze', input: {} })).status).toBe(401)
  expect((await handle({ action: 'settings-save', input: {} })).status).toBe(
    401,
  )
  expect(
    (await db.select().from(schema.auditEvents)).some(
      (x) => x.kind === 'login_failed',
    ),
  ).toBe(true)
})

it('persists local region analysis and ranks the imported catalog server-side', async () => {
  const result = (await workspaceMutation(
    database,
    'color-analysis-save',
    {
      assetId,
      region: { x: 10, y: 20, w: 30, h: 40 },
      palette: [{ hex: '#123456', share: 1 }],
    },
    actor,
  )) as any
  expect(result.matches[0].distance).toBe(0)
  const history = (await workspaceView(database, 'analyses')) as any
  expect(history.analyses[0].region).toEqual({ x: 10, y: 20, w: 30, h: 40 })
  expect(history.analyses[0].method).toBe('local-kmeans')
  await expect(
    workspaceMutation(
      database,
      'color-analysis-save',
      {
        assetId,
        region: { x: 90, y: 0, w: 20, h: 100 },
        palette: [{ hex: '#123456', share: 1 }],
      },
      actor,
    ),
  ).rejects.toThrow()
})
it('authenticated settings and AI routes reject cross-origin requests and remain disabled', async () => {
  const hash = hashPassword('fixture-password'),
    origin = 'https://library.example'
  const login = await handleLibrary(
    new Request(origin + '/api/library', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin },
      body: JSON.stringify({ action: 'login', password: 'fixture-password' }),
    }),
    () => database,
    hash,
  )
  const cookie = login.headers.get('set-cookie')!.split(';')[0]
  const request = (action: string, input: unknown, site = origin) =>
    new Request(origin + '/api/library', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: site, cookie },
      body: JSON.stringify({ action, input }),
    })
  expect(
    (
      await handleLibrary(
        request(
          'settings-save',
          { preferences: { palette: 'slate' } },
          'https://evil.example',
        ),
        () => database,
        hash,
      )
    ).status,
  ).toBe(403)
  expect(
    (
      await handleLibrary(
        request('settings-save', { preferences: { palette: 'slate' } }),
        () => database,
        hash,
      )
    ).status,
  ).toBe(200)
  expect(
    (
      await handleLibrary(
        request('settings-save', { ai: { enabled: true } }),
        () => database,
        hash,
      )
    ).status,
  ).toBe(400)
  const response = await handleLibrary(
    request('ai-analyze', { prompt: 'Describe', assetId, task: 'alt-text' }),
    () => database,
    hash,
  )
  expect(response.status).toBe(503)
  expect((await response.json()).error).toContain('No external request')
  expect(
    (await db.select().from(schema.auditEvents)).some(
      (x) => x.kind === 'ai_request_denied',
    ),
  ).toBe(true)
})

it('rejects empty edits and rolls back bulk hashtags that exceed per-item bounds', async () => {
  await expect(
    workspaceMutation(database, 'settings-save', {}, actor),
  ).rejects.toThrow('settings')
  await expect(
    workspaceMutation(database, 'asset-edit', { id: assetId }, actor),
  ).rejects.toThrow('details')
  await db
    .update(schema.savedItems)
    .set({ manualHashtags: Array.from({ length: 100 }, (_, n) => `tag${n}`) })
    .where(eq(schema.savedItems.id, id2))
  await expect(
    workspaceMutation(
      database,
      'items-bulk',
      {
        ids: [id2],
        kind: 'edit',
        patch: { hashtags: 'extra', tagMode: 'add' },
      },
      actor,
    ),
  ).rejects.toThrow('100')
  const [item] = await db
    .select()
    .from(schema.savedItems)
    .where(eq(schema.savedItems.id, id2))
  expect(item.manualHashtags).toHaveLength(100)
})
it('rejects monthly token and cost reservations before calling the provider', async () => {
  const adapter = { provider: 'test', model: 'vision', analyze: vi.fn() }
  for (const constraint of [{ monthlyTokens: 1 }, { monthlyMicroUsd: 1 }]) {
    await db.update(schema.appSettings).set({
      ai: aiPolicyInput.parse({
        enabled: true,
        provider: 'test',
        model: 'vision',
        monthlyRequests: 100,
        monthlyTokens: 100000,
        monthlyMicroUsd: 100000,
        maxInputTokens: 100,
        maxOutputTokens: 20,
        inputMicroUsdPerToken: 1,
        outputMicroUsdPerToken: 1,
        ...constraint,
      }),
    })
    await expect(
      analyzeImage(database, adapter, {
        actor,
        prompt: 'Analyze',
        assetId,
        task: 'colors',
      }),
    ).rejects.toThrow('limit')
  }
  expect(adapter.analyze).not.toHaveBeenCalled()
})
it('retains one product across multiple color sets and validates account settings', async () => {
  const first = (await workspaceMutation(
    database,
    'color-set-save',
    {
      name: 'DND',
      brand: 'DND',
      sourceUrl: 'https://www.dndgel.com/collections/dnd-duo',
    },
    actor,
  )) as { set: { id: string } }
  const second = (await workspaceMutation(
    database,
    'color-set-save',
    { name: 'DND Sheer', brand: 'DND' },
    actor,
  )) as { set: { id: string } }
  const row = { name: 'Shared pink', brand: 'DND', color: '#C9829B' }
  await workspaceMutation(
    database,
    'swatches-import',
    { rows: [{ ...row, colorSetId: first.set.id }] },
    actor,
  )
  const duplicate = await workspaceMutation(
    database,
    'swatches-import',
    { rows: [{ ...row, colorSetId: second.set.id }] },
    actor,
  )
  expect(duplicate).toEqual({ saved: 0, duplicates: 1 })
  const view = (await workspaceView(database, 'colors')) as {
    swatches: { name: string; setIds: string[] }[]
  }
  expect(view.swatches.find((x) => x.name === row.name)?.setIds.sort()).toEqual(
    [first.set.id, second.set.id].sort(),
  )
  await workspaceMutation(
    database,
    'settings-save',
    { ownerName: 'Keily' },
    actor,
  )
  const settings = (await workspaceView(database, 'settings')) as {
    ownerName: string
    role: string
  }
  expect(settings.ownerName).toBe('Keily')
  expect(settings.role).toBe('owner')
  await expect(
    workspaceMutation(database, 'settings-save', { ownerName: '' }, actor),
  ).rejects.toThrow()
})

it('keeps swatch collections separate with editable metadata, website links and reversible trash', async () => {
  const { set } = (await workspaceMutation(
    database,
    'color-set-save',
    {
      name: 'Independent catalog',
      brand: 'DND',
      sourceUrl: 'https://www.dndgel.com/collections/dnd-duo',
    },
    actor,
  )) as any
  const { id: imageItemId } = (await workspaceMutation(
    database,
    'swatch-image',
    { hash: 'f'.repeat(64), name: 'Reference only' },
    actor,
  )) as any
  await workspaceMutation(
    database,
    'swatches-import',
    {
      rows: [
        {
          name: 'Shade 999',
          brand: 'DND',
          color: '#102030',
          colorSetId: set.id,
          imageItemId,
          productUrl: 'https://www.dndgel.com/products/shade-999',
        },
      ],
    },
    actor,
  )
  const view = (await workspaceView(database, 'colors')) as any
  const swatch = view.swatches.find((x: any) => x.name === 'Shade 999')
  await workspaceMutation(
    database,
    'swatches-edit',
    {
      ids: [swatch.id],
      patch: {
        favorite: true,
        pinned: true,
        workflow: 'used',
        notes: 'Sampled',
        hashtags: ['Nails', 'nails'],
        altText: 'Dark swatch',
      },
    },
    actor,
  )
  expect(
    (await listItems(database, '', 0)).items.some((x) => x.id === imageItemId),
  ).toBe(false)
  await workspaceMutation(
    database,
    'color-set-update',
    {
      id: set.id,
      patch: { name: 'Renamed catalog', favorite: true, pinned: true },
    },
    actor,
  )
  await workspaceMutation(
    database,
    'swatches-edit',
    { ids: [swatch.id], patch: { trashed: true } },
    actor,
  )
  expect(
    ((await workspaceView(database, 'colors')) as any).swatches.some(
      (x: any) => x.id === swatch.id,
    ),
  ).toBe(false)
  await workspaceMutation(
    database,
    'swatches-edit',
    { ids: [swatch.id], patch: { trashed: false } },
    actor,
  )
  const restored = (
    (await workspaceView(database, 'colors')) as any
  ).swatches.find((x: any) => x.id === swatch.id)
  expect(restored).toMatchObject({
    favorite: true,
    pinned: true,
    workflow: 'used',
    hashtags: ['nails'],
    productUrl: 'https://www.dndgel.com/products/shade-999',
  })
  await workspaceMutation(database, 'color-set-delete', { id: set.id }, actor)
  expect(
    ((await workspaceView(database, 'colors')) as any).sets.some(
      (x: any) => x.id === set.id,
    ),
  ).toBe(false)
  expect(
    ((await workspaceView(database, 'colors')) as any).swatches.find(
      (x: any) => x.id === swatch.id,
    ).setIds,
  ).toEqual([])
})
it('filters exact hashtags separately from similar substring matches', async () => {
  await db
    .update(schema.savedItems)
    .set({ manualHashtags: ['nails'] })
    .where(eq(schema.savedItems.id, id))
  await db
    .update(schema.savedItems)
    .set({ manualHashtags: ['nailstyle'] })
    .where(eq(schema.savedItems.id, id2))
  expect(
    (await listItems(database, '', 0, 'all', 'nails')).items.map((x) => x.id),
  ).toContain(id)
  expect(
    (await listItems(database, '', 0, 'all', 'nails')).items.map((x) => x.id),
  ).not.toContain(id2)
  expect(
    (
      await listItems(database, '', 0, 'all', 'nails', 'all', false, 'similar')
    ).items.map((x) => x.id),
  ).toEqual(expect.arrayContaining([id, id2]))
})
