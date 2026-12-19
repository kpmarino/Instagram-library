import { Pool } from 'pg'
import { getDb } from '../src/db/client.server'
import {
  catalogTick,
  recoverCatalogWorker,
} from '../src/services/colors/catalog-import.server'
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 }),
  connection = await pool.connect()
const result = await connection.query(
  'select pg_try_advisory_lock(741931) as acquired',
)
if (!result.rows[0].acquired) {
  console.log('Another catalog worker is running.')
  connection.release()
  await pool.end()
  process.exit(0)
}
let stopping = false
process.on('SIGINT', () => (stopping = true))
process.on('SIGTERM', () => (stopping = true))
await recoverCatalogWorker(getDb())
console.log(
  'Product catalog worker ready. No Instagram capture; saved swatch request pacing, one operation at a time.',
)
try {
  while (!stopping) {
    try {
      const state = await catalogTick(getDb())
      if (state !== 'idle') console.log(`Catalog queue: ${state}`)
    } catch {
      console.error('Catalog queue unavailable; review local configuration.')
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
} finally {
  await connection.query('select pg_advisory_unlock(741931)')
  connection.release()
  await pool.end()
  process.exit(0)
}
