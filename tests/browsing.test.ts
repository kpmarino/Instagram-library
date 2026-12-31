import { beforeAll, afterAll, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import * as schema from '../src/db/schema'
import type { getDb } from '../src/db/client.server'
import { listItems } from '../src/services/library/items.server'
import { handleLibrary } from '../src/services/auth/library-http.server'
import { hashPassword } from '../src/services/auth/password.server'
import {
  groupLibraryItems,
  itemGroupLabel,
  postDateRangeInput,
} from '../src/domain/items/browsing'
const pg = new PGlite({ extensions: { vector } })
const db = drizzle(pg, { schema })
const database = () => db as unknown as ReturnType<typeof getDb>
const rows = Array.from({ length: 32 }, (_, i) => ({
  originalUrl: `https://www.instagram.com/p/GROUP${i}/`,
  canonicalUrl: `https://www.instagram.com/p/GROUP${i}/`,
  source: 'instagram',
  creator: i < 27 ? (i % 2 ? '@AUTHOR' : 'author') : i === 27 ? 'Zed' : null,
  title: `${String(32 - i).padStart(2, '0')} Group item`,
  notes: 'group-fixture',
  pinned: i === 1,
  savedAt: new Date('2026-12-30T00:00:00Z'),
  sourceMetadata: {
    publishedDateText:
      i < 27
        ? 'February 29, 2024'
        : i === 27
          ? 'March 1, 2024'
          : ['February 29, 2023', 'April 31, 2024', 'today', 'March 1'][i - 28],
    mediaClassification: 'image-only',
  },
}))
let collectionId = ''
beforeAll(async () => {
  await migrate(db, { migrationsFolder: './src/db/migrations' })
  const [c] = await db
    .insert(schema.collections)
    .values({ name: 'Group fixture' })
    .returning()
  collectionId = c.id
  const items = await db.insert(schema.savedItems).values(rows).returning()
  await db
    .insert(schema.itemCollections)
    .values(items.map((item) => ({ itemId: item.id, collectionId })))
}, 30000)
afterAll(async () => {
  await pg.close()
})
const list = (
  page = 0,
  browsing: { groupBy?: string; dateFrom?: string; dateTo?: string } = {},
  selectAll = false,
  sort = 'title-asc',
  query = 'group-fixture',
) =>
  listItems(
    database(),
    query,
    page,
    collectionId,
    '',
    'all',
    selectAll,
    'exact',
    sort,
    undefined,
    'all',
    'all',
    browsing,
  )
it('groups the full matching collection before pagination, normalizes authors, and pins within groups', async () => {
  const first = await list(0, { groupBy: 'author' })
  const next = await list(1, { groupBy: 'author' })
  expect(first.groups).toEqual([
    { key: 'author', count: 27 },
    { key: 'zed', count: 1 },
    { key: null, count: 4 },
  ])
  expect(first.total).toBe(32)
  expect(first.items).toHaveLength(25)
  expect(first.items[0].canonicalUrl).toBe(rows[1].canonicalUrl)
  expect(first.items.every((item) => item.groupKey === 'author')).toBe(true)
  expect(next.items.map((item) => item.groupKey)).toEqual([
    'author',
    'author',
    'zed',
    null,
    null,
    null,
    null,
  ])
  expect(
    new Set([...first.items, ...next.items].map((item) => item.id)).size,
  ).toBe(32)
  expect(
    groupLibraryItems([...first.items, ...next.items]).map(
      (group) => group.items.length,
    ),
  ).toEqual([27, 1, 4])
  expect(
    (await list(0, { groupBy: 'author' }, true)).selectionIds,
  ).toHaveLength(32)
})
it('uses original post dates for month groups and inclusive ranges, never save dates or guessed years', async () => {
  const grouped = await list(0, { groupBy: 'month' })
  expect(grouped.groups).toEqual([
    { key: '2024-03', count: 1 },
    { key: '2024-02', count: 27 },
    { key: null, count: 4 },
  ])
  expect(grouped.items[0].postDate).toBe('2024-03-01')
  const single = await list(
    0,
    { groupBy: 'month', dateFrom: '2024-02-29', dateTo: '2024-02-29' },
    true,
  )
  expect(single.total).toBe(27)
  expect(single.selectionIds).toHaveLength(27)
  expect(single.totalPages).toBe(2)
  expect(single.groups).toEqual([{ key: '2024-02', count: 27 }])
  expect(
    (await list(1, { dateFrom: '2024-02-29', dateTo: '2024-03-01' })).items,
  ).toHaveLength(3)
  expect(
    (await list(0, { dateFrom: '2026-12-30', dateTo: '2026-12-30' })).total,
  ).toBe(0)
  expect((await list(0, { dateTo: '2024-02-29' })).total).toBe(27)
  expect((await list(0, { dateFrom: '2024-03-01' })).total).toBe(1)
})
it('keeps search, counts, grouping and select-all aligned', async () => {
  const result = await list(
    0,
    { groupBy: 'status', dateFrom: '2024-02-29', dateTo: '2024-03-01' },
    true,
    'title-asc',
    '01 Group item',
  )
  expect(result.total).toBe(0) // This item has an invalid source date, despite a valid save date.
  expect(result.groups).toEqual([])
  expect(result.selectionIds).toEqual([])
  for (const groupBy of ['status', 'media', 'archive', 'hashtag']) {
    const result = await list(0, { groupBy })
    expect(result.groups).toEqual([
      {
        key: (
          {
            status: 'new',
            media: 'non-video',
            archive: 'pending',
            hashtag: null,
          } as Record<string, string | null>
        )[groupBy],
        count: 32,
      },
    ])
  }
})
it('fails closed for invalid or reversed dates and unknown grouping', async () => {
  for (const dates of [
    { from: '2023-02-29', to: '' },
    { from: '2024-03-02', to: '2024-03-01' },
    { from: '0000-01-01', to: '' },
  ])
    expect(postDateRangeInput.safeParse(dates).success).toBe(false)
  await expect(list(0, { groupBy: 'unknown' })).rejects.toThrow()
  expect(itemGroupLabel('month', '2024-02')).toBe('February 2024')
  expect(itemGroupLabel('month', null)).toBe('Unknown post date')
  expect(itemGroupLabel('month', 'author')).toBe('Unknown post date')
})
it('validates grouping and date parameters through the authenticated HTTP endpoint', async () => {
  const origin = 'https://library.example'
  const password = 'browsing-test-password'
  const hash = hashPassword(password)
  const login = await handleLibrary(
    new Request(`${origin}/api/library`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'login', password }),
    }),
    database,
    hash,
  )
  const cookie = login.headers.get('set-cookie')!.split(';')[0]
  const get = (query: string) =>
    handleLibrary(
      new Request(`${origin}/api/library?${query}`, { headers: { cookie } }),
      database,
      hash,
    )
  for (const query of [
    'groupBy=nope',
    'dateFrom=2024-02-30',
    'dateFrom=2024-03-02&dateTo=2024-03-01',
  ])
    expect((await get(query)).status).toBe(400)
  const response = await get(
    `collection=${collectionId}&groupBy=month&dateFrom=2024-03-01&dateTo=2024-03-01&select=all`,
  )
  expect(response.status).toBe(200)
  const result = await response.json()
  expect(result.total).toBe(1)
  expect(result.groups).toEqual([{ key: '2024-03', count: 1 }])
  expect(result.items[0].postDate).toBe('2024-03-01')
  expect(result.selectionIds).toEqual([result.items[0].id])
})

it('rejects malformed captured dates safely and accepts ISO dates without timezone shifts', async () => {
  const cases: [string, string, string | null][] = [
    ['instagram', '2024-02-29', '2024-02-29'],
    ['instagram', '  March 1, 2024  ', '2024-03-01'],
    ['instagram', '2024-02-30', null],
    ['instagram', '2024-00-01', null],
    ['instagram', '2024-01-00', null],
    ['instagram', '0000-01-01', null],
    ['instagram', 'Unknown 1, 2024', null],
    ['instagram', 'March 1', null],
    ['instagram', 'March 1, 2024 12:00', null],
    ['web', 'March 1, 2024', null],
  ]
  for (const [i, [source, publishedDateText, expected]] of cases.entries()) {
    await db.insert(schema.savedItems).values({
      source,
      originalUrl: `https://example.org/date-edge/${i}`,
      canonicalUrl: `https://example.org/date-edge/${i}`,
      notes: 'date-edge-only',
      sourceMetadata: { publishedDateText },
    })
    const result = await listItems(
      database(),
      `https://example.org/date-edge/${i}`,
      0,
    )
    expect(result.items[0].postDate).toBe(expected)
  }
  const filtered = await listItems(
    database(),
    'date-edge-only',
    0,
    'all',
    '',
    'all',
    true,
    'exact',
    'saved-desc',
    undefined,
    'all',
    'all',
    { groupBy: 'month', dateFrom: '2024-02-29', dateTo: '2024-03-01' },
  )
  expect(filtered.total).toBe(2)
  expect(filtered.groups).toEqual([
    { key: '2024-03', count: 1 },
    { key: '2024-02', count: 1 },
  ])
})
