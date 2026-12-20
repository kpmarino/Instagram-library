import {
  MAX_BULK_LINKS,
  MAX_BULK_TEXT,
  parseBulkImport,
  type BulkEntry,
  type BulkReport,
  type BulkResult,
} from './bulk'

// Leave room for the action, collection UUID and JSON framing within 32 KiB.
const MAX_BLOCK_JSON_BYTES = 30000
export type ImportBlock = { entries: BulkEntry[]; text: string }
export type ImportPlan = {
  entries: BulkEntry[]
  invalid: BulkResult[]
  blocks: ImportBlock[]
}
export type ImportCheckpoint = { completed: number; results: BulkResult[] }

export function planBulkImport(raw: unknown): ImportPlan {
  const entries = parseBulkImport(raw)
  const blocks: ImportBlock[] = []
  const invalid: BulkResult[] = []
  let pending: BulkEntry[] = []
  let text = ''
  const flush = () => {
    if (pending.length) blocks.push({ entries: pending, text })
    pending = []
    text = ''
  }
  for (const entry of entries) {
    if (entry.error) {
      invalid.push({ ...entry, status: 'invalid' })
      continue
    }
    const combined = text ? `${text}\n${entry.url}` : entry.url
    if (
      pending.length &&
      (pending.length === MAX_BULK_LINKS ||
        combined.length > MAX_BULK_TEXT ||
        new TextEncoder().encode(JSON.stringify(combined)).byteLength >
          MAX_BLOCK_JSON_BYTES)
    )
      flush()
    pending.push(entry)
    text = text ? `${text}\n${entry.url}` : entry.url
  }
  flush()
  return { entries, invalid, blocks }
}

export function importReport(results: BulkResult[]): BulkReport {
  const counts: BulkReport['counts'] = {
    saved: 0,
    duplicate: 0,
    invalid: 0,
    failed: 0,
  }
  for (const result of results) counts[result.status]++
  return { results: [...results].sort((a, b) => a.line - b.line), counts }
}

// Only one request is in flight. A rejected request leaves the previous
// checkpoint intact, so a retry starts at that block rather than at block one.
export async function runBulkImport(
  plan: ImportPlan,
  send: (text: string) => Promise<BulkReport>,
  onCheckpoint: (checkpoint: ImportCheckpoint) => void,
  start: ImportCheckpoint = { completed: 0, results: plan.invalid },
): Promise<BulkReport> {
  let checkpoint = start
  for (let index = checkpoint.completed; index < plan.blocks.length; index++) {
    const block = plan.blocks[index]
    const report = await send(block.text)
    const lines = new Set(report.results.map((result) => result.line))
    if (
      report.results.length !== block.entries.length ||
      lines.size !== block.entries.length ||
      report.results.some(
        (result) =>
          !Number.isInteger(result.line) || !block.entries[result.line - 1],
      )
    )
      throw new Error('Incomplete block result. Retry this block safely.')
    const mapped = report.results.map((result) => ({
      ...result,
      line: block.entries[result.line - 1].line,
    }))
    checkpoint = {
      completed: index + 1,
      results: [...checkpoint.results, ...mapped],
    }
    onCheckpoint(checkpoint)
  }
  return importReport(checkpoint.results)
}
