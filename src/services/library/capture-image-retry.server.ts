import { reconcileCaptureIssues } from './capture-resolution.server'
import { requireFeature } from '../settings/features.server'
import { and, asc, eq, sql } from 'drizzle-orm'
import { z } from 'zod'
import type { getDb } from '../../db/client.server'
import { captureJobs, captureJobItems, savedItems } from '../../db/schema'
import { LibraryInputError } from './collections.server'

// Read-only planning for the local admin command. Applying uses queue-retry,
// which preserves the original report, pacing, queue pause and captured files.
export async function imageRetryPlan(
  db: ReturnType<typeof getDb>,
  rawJobId: string,
) {
  await requireFeature(db, 'debugTools', false)
  const jobId = z.uuid().parse(rawJobId)
  const [job] = await db
    .select()
    .from(captureJobs)
    .where(eq(captureJobs.id, jobId))
  if (!job || !['completed', 'cancelled'].includes(job.status))
    throw new LibraryInputError(
      'Finish or cancel this run before retrying issues.',
    )
  const recorded = await db
    .select({
      itemId: savedItems.id,
      status: captureJobItems.status,
      issue: captureJobItems.issue,
      title: savedItems.title,
      position: captureJobItems.position,
    })
    .from(captureJobItems)
    .innerJoin(savedItems, eq(savedItems.id, captureJobItems.itemId))
    .where(
      and(
        eq(captureJobItems.jobId, jobId),
        eq(captureJobItems.status, 'skipped'),
        eq(savedItems.source, 'instagram'),
        sql`${savedItems.deletedAt} IS NULL`,
        sql`${captureJobItems.issue}->>'category' = 'missing-media'`,
        sql`${captureJobItems.issue}->>'recovery' = 'images'`,
        sql`${captureJobItems.issue}->>'resolvedAt' IS NULL`,
      ),
    )
    .orderBy(asc(captureJobItems.position))
  const current = await reconcileCaptureIssues(db, recorded)
  const items = current
    .filter((row) => !row.issue?.resolvedAt)
    .map(({ itemId, title, position }) => ({ itemId, title, position }))
  return { jobId, name: job.name, items }
}
