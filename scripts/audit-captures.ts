import { parseArgs } from 'node:util'
import { writeFile } from 'node:fs/promises'
import { getDb } from '../src/db/client.server'
import { auditCaptures } from '../src/services/library/capture-audit.server'
import { mutateCaptureQueue } from '../src/services/library/capture-queue.server'
import { mediaStore } from '../src/services/media/storage.server'
const { values } = parseArgs({
  options: {
    backfill: { type: 'boolean', default: false },
    apply: { type: 'boolean', default: false },
    report: { type: 'string' },
  },
})
const db = getDb()
try {
  const report = await auditCaptures(db, mediaStore(), values.backfill)
  const ids = report.items
    .filter((i) => i.refreshable && !i.pending)
    .map((i) => i.itemId)
  const jobs = []
  if (values.report)
    await writeFile(
      values.report,
      JSON.stringify({ ...report, refreshIds: ids }, null, 2),
      { mode: 0o600 },
    )
  if (values.apply)
    for (let offset = 0; offset < ids.length; offset += 250)
      jobs.push(
        await mutateCaptureQueue(db, 'queue-capture', {
          ids: ids.slice(offset, offset + 250),
          refresh: true,
        }),
      )
  console.log(
    JSON.stringify(
      {
        scanned: report.scanned,
        checkedImages: report.checkedImages,
        dimensionsUpdated: report.dimensionsUpdated,
        ignoredDeleted: report.ignoredDeleted,
        incomplete: report.items.length,
        alreadyPending: report.items.filter((i) => i.pending).length,
        recordingOnly: report.items.filter((i) => !i.refreshable).length,
        selectedForRefresh: ids.length,
        jobs,
      },
      null,
      2,
    ),
  )
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
} finally {
  await db.$client.end()
}
