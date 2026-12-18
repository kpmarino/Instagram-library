import { expect, it, vi } from 'vitest'
import {
  planBulkImport,
  runBulkImport,
  type ImportCheckpoint,
} from '../src/domain/items/bulk-import'
import { parseBulkLinks, parseBulkImport } from '../src/domain/items/bulk'
import { bulkSave } from '../src/services/ingestion/bulk-save'
const links = (count: number) =>
  Array.from(
    { length: count },
    (_, index) => `https://example.org/${index}`,
  ).join('\n')

it.each([
  [100, [100]],
  [101, [100, 1]],
  [251, [100, 100, 51]],
])('plans %i links into ordered blocks', (count, expected) => {
  const plan = planBulkImport(links(count as number))
  expect(plan.blocks.map((block) => block.entries.length)).toEqual(expected)
  expect(
    plan.blocks.flatMap((block) =>
      parseBulkLinks(block.text).map((entry) => entry.url),
    ),
  ).toEqual(plan.entries.map((entry) => entry.url))
})
it('supports the larger paste without relaxing the server batch bound', () => {
  expect(parseBulkImport(links(10000))).toHaveLength(10000)
  expect(() => parseBulkImport(links(10001))).toThrow('10,000')
  expect(() => parseBulkImport('a'.repeat(2000001))).toThrow('2,000,000')
  expect(() => parseBulkLinks(links(101))).toThrow('100')
})
it('fits long Unicode and JSON-escaped links within text and UTF-8 request limits', () => {
  const url = `https://example.org/${'色'.repeat(700)}?value="quoted"`
  const plan = planBulkImport(Array.from({ length: 100 }, () => url).join('\n'))
  expect(plan.blocks.length).toBeGreaterThan(1)
  for (const block of plan.blocks) {
    expect(block.entries.length).toBeLessThanOrEqual(100)
    expect(block.text.length).toBeLessThanOrEqual(20000)
    expect(
      new TextEncoder().encode(
        JSON.stringify({
          action: 'bulk-capture',
          text: block.text,
          collectionId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        }),
      ).length,
    ).toBeLessThan(32768)
    expect(parseBulkLinks(block.text)).toHaveLength(block.entries.length)
  }
})
it('keeps original line numbers and local invalid results across blocks', async () => {
  const text = `\ninvalid\n${links(101)
    .split('\n')
    .map((url) => `- [Link](${url})`)
    .join('\n\n')}\nhttps://user:secret@example.org/`
  const plan = planBulkImport(text)
  const sent: string[] = []
  const report = await runBulkImport(
    plan,
    async (text) => {
      sent.push(text)
      return bulkSave(text, async () => ({ created: true }))
    },
    () => {},
  )
  expect(report.counts).toEqual({
    saved: 101,
    duplicate: 0,
    invalid: 2,
    failed: 0,
  })
  expect(report.results.map((result) => result.line)).toEqual(
    plan.entries.map((entry) => entry.line),
  )
  expect(sent.join('\n')).not.toContain('user:secret')
  expect(report.results.at(-1)?.status).toBe('invalid')
})
it('sends only one block at a time and continues after individual link failures', async () => {
  const plan = planBulkImport(links(201))
  let inFlight = 0,
    maximum = 0
  const checkpoints: number[] = []
  const report = await runBulkImport(
    plan,
    async (text) => {
      maximum = Math.max(maximum, ++inFlight)
      const result = await bulkSave(text, async ({ url }) => {
        await Promise.resolve()
        if (url.endsWith('/10')) throw new Error('Cannot save')
        return { created: true }
      })
      inFlight--
      return result
    },
    (checkpoint) => checkpoints.push(checkpoint.completed),
  )
  expect(maximum).toBe(1)
  expect(checkpoints).toEqual([1, 2, 3])
  expect(report.counts).toEqual({
    saved: 200,
    failed: 1,
    duplicate: 0,
    invalid: 0,
  })
})
it('resumes the interrupted block without resending completed blocks or overwriting duplicates', async () => {
  const plan = planBulkImport(`${links(200)}\nhttps://example.org/0`)
  const stored = new Map<string, { title: string; notes: string }>()
  stored.set('https://example.org/0', {
    title: 'Owner title',
    notes: 'Keep these notes',
  })
  const save = async ({ url }: { url: string }) => {
    if (stored.has(url)) return { created: false }
    stored.set(url, { title: '', notes: '' })
    return { created: true }
  }
  let checkpoint: ImportCheckpoint | undefined
  const send = vi.fn(async (text: string) => {
    if (send.mock.calls.length === 2) {
      // Simulate a connection loss after some of the current block committed.
      await bulkSave(text.split('\n').slice(0, 10).join('\n'), save)
      throw new Error('Connection lost')
    }
    return bulkSave(text, save)
  })
  await expect(
    runBulkImport(plan, send, (value) => {
      checkpoint = value
    }),
  ).rejects.toThrow('Connection lost')
  expect(checkpoint?.completed).toBe(1)
  const report = await runBulkImport(
    plan,
    send,
    (value) => {
      checkpoint = value
    },
    checkpoint,
  )
  expect(send.mock.calls.map(([text]) => text.split('\n')[0])).toEqual([
    'https://example.org/0',
    'https://example.org/100',
    'https://example.org/100',
    'https://example.org/0',
  ])
  expect(report.results).toHaveLength(201)
  expect(report.counts.saved + report.counts.duplicate).toBe(201)
  expect(checkpoint?.completed).toBe(3)
  expect(stored.size).toBe(200)
  expect(stored.get('https://example.org/0')).toEqual({
    title: 'Owner title',
    notes: 'Keep these notes',
  })
})
it('does not checkpoint an incomplete or duplicated server result', async () => {
  const plan = planBulkImport(links(2))
  const checkpoint = vi.fn()
  for (const lines of [[1], [1, 1], [1, 3]]) {
    const send = async () => ({
      results: lines.map((line) => ({
        line,
        url: 'https://example.org',
        status: 'saved' as const,
      })),
      counts: { saved: lines.length, duplicate: 0, invalid: 0, failed: 0 },
    })
    await expect(runBulkImport(plan, send, checkpoint)).rejects.toThrow(
      'Incomplete block result',
    )
  }
  expect(checkpoint).not.toHaveBeenCalled()
})
