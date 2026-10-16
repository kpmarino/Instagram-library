import type { getDb } from '../../db/client.server'
import { requireFeature } from '../settings/features.server'
import { saveItem } from './save-item'
export async function saveWithPolicy(
  db: ReturnType<typeof getDb>,
  input: unknown,
) {
  await requireFeature(db, 'editing')
  return saveItem(db, input)
}
