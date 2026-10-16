import { Pool } from 'pg'
import { getDb } from '../src/db/client.server'
import { mediaStore } from '../src/services/media/storage.server'
import { captureQueueTick } from '../src/services/media/capture-worker.server'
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
let failed = false
process.on('SIGINT', () => {
  stopping = true
})
process.on('SIGTERM', () => {
  stopping = true
})
console.log(
  'Unattended public-post capture worker running. Retained uncropped images are validated before source retrieval; deleted posts are ignored. Collection pauses and post pacing are enforced in PostgreSQL.',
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
      console.error(
        'Capture worker stopped after a local failure. Review diagnostics; no automatic retry.',
      )
      stopping = true
      failed = true
    }
    // Poll only local queue state, never Instagram, while idle or cooling down.
    await new Promise((resolve) => setTimeout(resolve, 10000))
  }
} finally {
  await connection.query('select pg_advisory_unlock(741923)')
  connection.release()
  await pool.end()
  process.exit(failed ? 1 : 0)
}
