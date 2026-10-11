import { Pool } from 'pg'
import { getDb } from '../src/db/client.server'
import { mediaStore } from '../src/services/media/storage.server'
import { captureQueueTick } from '../src/services/media/capture-worker.server'
if (process.env.PREVIEW_ONLY === '1')
  throw new Error(
    'Source capture is disabled in the isolated preview. Use the primary capture worktree.',
  )
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 })
const connection = await pool.connect()
const lock = await connection.query(
  'select pg_try_advisory_lock(741923) as acquired',
)
if (!lock.rows[0].acquired) {
  console.log('Another capture worker is already running.')
  connection.release()
  await pool.end()
  process.exit(0)
}
let stopping = false
process.on('SIGINT', () => {
  stopping = true
})
process.on('SIGTERM', () => {
  stopping = true
})
console.log(
  'Unattended public-post capture worker running. Collection pauses and post pacing are enforced in PostgreSQL.',
)
try {
  const store = mediaStore()
  while (!stopping) {
    try {
      await connection.query('select 1')
      const state = await captureQueueTick(getDb(), store)
      if (['captured', 'blocked'].includes(state))
        console.log(`Capture queue: ${state}`)
    } catch {
      console.error('Queue unavailable; no source request was started.')
    }
    // Poll only local queue state, never Instagram, while idle or cooling down.
    await new Promise((resolve) => setTimeout(resolve, 10000))
  }
} finally {
  await connection.query('select pg_advisory_unlock(741923)')
  connection.release()
  await pool.end()
  process.exit(0)
}
