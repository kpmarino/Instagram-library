import { randomUUID } from 'node:crypto'
import { and, asc, desc, eq, sql } from 'drizzle-orm'
import type { getDb } from '../../db/client.server'
import {
  appSettings,
  captureJobItems,
  captureJobs,
  captureQueue,
} from '../../db/schema'
import type { BulkResult } from '../../domain/items/bulk'
import { preferencesInput } from '../../domain/settings/preferences'
import {
  LibraryInputError,
  saveToCollection,
} from '../library/collections.server'
import {
  assertFeaturePolicy,
  readFeaturePolicy,
} from '../settings/features.server'

// A link, its initial filing, and its durable capture entry commit together.
// The queue lock is shared with manual scheduling and worker job transitions.
export async function importLink(
  db: ReturnType<typeof getDb>,
  input: { url: string },
  collectionId: string | null,
) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(741922)`)
    const policy = await readFeaturePolicy(tx)
    assertFeaturePolicy(policy, 'editing')
    const result = await saveToCollection(tx, input, collectionId)
    const withCapture = (capture: NonNullable<BulkResult['capture']>) => ({
      ...result,
      capture,
    })
    const { item } = result
    if (
      item.source !== 'instagram' ||
      item.deletedAt ||
      item.archiveStatus === 'archived'
    )
      return withCapture('not-needed')
    const [previous] = await tx
      .select({
        status: captureJobs.status,
        outcome: captureJobItems.status,
        issue: captureJobItems.issue,
      })
      .from(captureJobItems)
      .innerJoin(captureJobs, eq(captureJobs.id, captureJobItems.jobId))
      .where(eq(captureJobItems.itemId, item.id))
      .orderBy(
        sql`case when ${captureJobs.status} in ('queued','active') and ${captureJobItems.status} in ('queued','awaiting_capture') then 0 else 1 end`,
        desc(captureJobs.createdAt),
      )
      .limit(1)
    if (previous) {
      if (
        ['queued', 'active'].includes(previous.status) &&
        ['queued', 'awaiting_capture'].includes(previous.outcome)
      )
        return withCapture('pending')
      return withCapture(
        previous.outcome === 'captured' && !previous.issue
          ? 'not-needed'
          : 'review',
      )
    }
    if (!policy.flags.capture) return withCapture('disabled')
    await tx.insert(captureQueue).values({ id: 1 }).onConflictDoNothing()
    // Fill only queued import jobs. Never append to a worker's active snapshot.
    const [pending] = await tx
      .select({
        id: captureJobs.id,
        nextPosition: sql<number>`(select coalesce(max(position), -1)::int + 1 from capture_job_items where job_id = ${captureJobs.id})`,
      })
      .from(captureJobs)
      .where(
        and(
          eq(captureJobs.status, 'queued'),
          sql`${captureJobs.scope} like 'import:%'`,
          sql`(select count(*) from capture_job_items where job_id = ${captureJobs.id}) < 250`,
        ),
      )
      .orderBy(asc(captureJobs.createdAt), asc(captureJobs.id))
      .limit(1)
    let jobId = pending?.id
    if (!jobId) {
      const [open] = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(captureJobs)
        .where(sql`${captureJobs.status} in ('queued','active')`)
      if (open.total >= 100)
        throw new LibraryInputError(
          'The capture queue is full. Retry this link after pending jobs finish.',
        )
      const [settings] = await tx.select().from(appSettings)
      const [job] = await tx
        .insert(captureJobs)
        .values({
          scope: `import:${randomUUID()}`,
          name: 'Imported links',
          cooldownMinutes: preferencesInput.parse(settings?.preferences ?? {})
            .capturePauseMinutes,
        })
        .returning({ id: captureJobs.id })
      jobId = job.id
    }
    await tx
      .insert(captureJobItems)
      .values({ jobId, itemId: item.id, position: pending?.nextPosition ?? 0 })
    return withCapture('queued')
  })
}
