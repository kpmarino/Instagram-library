import { parseArgs } from 'node:util'
import { Pool } from 'pg'
import { drizzle } from 'drizzle-orm/node-postgres'
import * as schema from '../src/db/schema'
import { imageRetryPlan } from '../src/services/library/capture-image-retry.server'
import { mutateCaptureQueue } from '../src/services/library/capture-queue.server'

const { values } = parseArgs({
  options: {
    job: { type: 'string' },
    apply: { type: 'boolean', default: false },
    help: { type: 'boolean', default: false },
  },
})
if (values.help || !values.job) {
  console.log(
    'Usage: npm run capture:retry-images -- --job <run UUID> [--apply]',
  )
  console.log(
    'Default: list unresolved missing-image failures without changing anything.',
  )
  console.log(
    '--apply queues those images using the existing retry service. It does not resume a paused queue.',
  )
  if (!values.help) process.exitCode = 1
} else {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 })
  try {
    const db = drizzle(pool, { schema })
    const plan = await imageRetryPlan(db, values.job)
    console.log(
      `${plan.name}: ${plan.items.length} unresolved missing-image failures.`,
    )
    for (const item of plan.items)
      console.log(`${item.position + 1}. ${item.itemId} ${item.title ?? ''}`)
    if (!plan.items.length) console.log('Nothing to retry.')
    else if (!values.apply)
      console.log('Read-only preview. Add --apply to queue this selection.')
    else {
      const result = await mutateCaptureQueue(db, 'queue-retry', {
        jobId: plan.jobId,
        ids: plan.items.map((item) => item.itemId),
      })
      console.log(
        result?.duplicate
          ? 'This selection is already queued.'
          : 'Image retries queued.',
      )
      console.log(
        'Existing pause, pacing and source restrictions are preserved. An unpaused worker may process the new job.',
      )
    }
  } finally {
    await pool.end()
  }
}
