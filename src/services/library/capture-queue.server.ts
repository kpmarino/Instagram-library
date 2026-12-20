import { reconcileCaptureIssues } from './capture-resolution.server'
import { requireFeature } from '../settings/features.server'
import { captureIssue } from '../../domain/media/capture-issue'
import { missingInstagramVideo } from './missing-videos.server'
import { libraryItemOrder } from './items.server'
import { itemSortInput } from '../../domain/items/sorting'
import { delaySeconds } from '../../domain/settings/pacing'
import { createHash } from 'node:crypto'
import { capturePauseInput } from '../../domain/settings/capture'
import { preferencesInput } from '../../domain/settings/preferences'
import { and, asc, eq, ne, sql, inArray } from 'drizzle-orm'
import { z } from 'zod'
import {
  appSettings,
  captureJobs,
  captureJobItems,
  captureQueue,
  collections,
  savedItems,
  archivedAssets,
} from '../../db/schema'
import type { getDb } from '../../db/client.server'
import { LibraryInputError } from './collections.server'
type Db = ReturnType<typeof getDb>
export const queueInput = z
  .object({
    scope: z
      .union([
        z.literal('all'),
        z.literal('unfiled'),
        z.uuid(),
        z.templateLiteral(['item:', z.uuid()]),
      ])
      .optional(),
    ids: z.array(z.uuid()).min(1).max(250).optional(),
    sort: itemSortInput.default('saved-desc'),
    refresh: z.boolean().default(false),
    videoOnly: z.boolean().default(false),
    pacingEnabled: z.boolean().default(true),
    cooldownMinutes: capturePauseInput.optional(),
  })
  .strict()
  .refine((x) => !!x.scope !== !!x.ids, {
    message: 'Choose a scope or selected posts.',
  })
  .refine((x) => !x.videoOnly || !!x.ids, {
    message: 'Select posts to download missing videos.',
  })
export async function readCaptureQueue(db: Db) {
  const [settings] = await db.select().from(appSettings)
  const cooldownMinutes = preferencesInput.parse(
    settings?.preferences ?? {},
  ).capturePauseMinutes
  const [control] = await db.select().from(captureQueue)
  const jobFields = {
    id: captureJobs.id,
    scope: captureJobs.scope,
    retryOf: captureJobs.retryOf,
    name: captureJobs.name,
    status: captureJobs.status,
    cooldownMinutes: captureJobs.cooldownMinutes,
    forceRefresh: captureJobs.forceRefresh,
    pacingEnabled: captureJobs.pacingEnabled,
    createdAt: captureJobs.createdAt,
    total: sql<number>`(select count(*)::int from capture_job_items where job_id = capture_jobs.id)`,
    captured: sql<number>`(select count(*)::int from capture_job_items where job_id = capture_jobs.id and status = 'captured')`,
    skipped: sql<number>`(select count(*)::int from capture_job_items where job_id = capture_jobs.id and status = 'skipped')`,
    pending: sql<number>`(select count(*)::int from capture_job_items where job_id = capture_jobs.id and status in ('queued','awaiting_capture') and issue is null)`,
    done: sql<number>`(select count(*)::int from capture_job_items where job_id = capture_jobs.id and status in ('captured','skipped'))`,
  }
  const history = await db
    .select(jobFields)
    .from(captureJobs)
    .where(sql`${captureJobs.status} IN ('completed','cancelled')`)
    .orderBy(sql`${captureJobs.createdAt} desc`, asc(captureJobs.id))
    .limit(100)
  const jobs = await db
    .select(jobFields)
    .from(captureJobs)
    .orderBy(
      sql`case when ${captureJobs.status} IN ('queued','active') then 0 else 1 end`,
      sql`${captureJobs.createdAt} desc`,
      asc(captureJobs.id),
    )
    .limit(100)
  const [current] = await db
    .select({
      jobId: captureJobItems.jobId,
      itemId: captureJobItems.itemId,
      canonicalUrl: savedItems.canonicalUrl,
      title: savedItems.title,
      status: captureJobItems.status,
    })
    .from(captureJobItems)
    .innerJoin(captureJobs, eq(captureJobs.id, captureJobItems.jobId))
    .innerJoin(savedItems, eq(savedItems.id, captureJobItems.itemId))
    .where(
      and(
        eq(captureJobs.status, 'active'),
        eq(captureJobItems.status, 'awaiting_capture'),
      ),
    )
    .limit(1)
  const recorded = await db
    .select({
      jobId: captureJobItems.jobId,
      itemId: captureJobItems.itemId,
      position: captureJobItems.position,
      status: captureJobItems.status,
      issue: captureJobItems.issue,
      sourceUrl: savedItems.originalUrl,
      contentType: savedItems.contentType,
      mediaClassification: sql<
        string | null
      >`${savedItems.sourceMetadata}->>'mediaClassification'`,
      hasVideo: sql<boolean>`exists(select 1 from archived_assets where item_id = ${savedItems.id} and disabled_at is null and mime_type like 'video/%')`,
    })
    .from(captureJobItems)
    .innerJoin(savedItems, eq(savedItems.id, captureJobItems.itemId))
    .where(
      and(
        sql`${captureJobItems.issue} IS NOT NULL`,
        inArray(captureJobItems.jobId, [
          ...new Set([...jobs, ...history].map((j) => j.id)),
        ]),
      ),
    )
    .orderBy(captureJobItems.position)
  const report = await reconcileCaptureIssues(db, recorded)
  const attention = new Map<string, number>()
  for (const row of report)
    if (row.issue && !row.issue.resolvedAt && row.status !== 'captured')
      attention.set(row.jobId, (attention.get(row.jobId) ?? 0) + 1)
  const withAttention = <T extends { id: string }>(job: T) => ({
    ...job,
    attention: attention.get(job.id) ?? 0,
  })
  return {
    report,
    cooldownMinutes,
    control: control ?? {
      paused: 0,
      stopReason: null,
      stopCategory: null,
      nextCollectionAt: null,
      nextPostAt: null,
    },
    jobs: jobs.map(withAttention),
    history: history.map(withAttention),
    current: current ?? null,
    serverTime: new Date().toISOString(),
    mode: 'unattended-public' as const,
  }
}
export async function mutateCaptureQueue(
  db: Db,
  action: string,
  raw: unknown,
  now = new Date(),
  retryOf?: string,
) {
  if (
    [
      'queue-retry',
      'queue-capture',
      'queue-next',
      'queue-resume',
      'queue-resume-now',
      'queue-skip-wait',
    ].includes(action)
  )
    await requireFeature(db, 'capture')
  if (action === 'queue-retry') {
    const { jobId, ids } = z
      .object({ jobId: z.uuid(), ids: z.array(z.uuid()).min(1).max(250) })
      .strict()
      .parse(raw)
    const [job] = await db
      .select()
      .from(captureJobs)
      .where(eq(captureJobs.id, jobId))
    if (!job || !['completed', 'cancelled'].includes(job.status))
      throw new LibraryInputError(
        'Finish or cancel this run before retrying issues.',
      )
    const recordedIssues = await db
      .select()
      .from(captureJobItems)
      .where(
        and(
          eq(captureJobItems.jobId, jobId),
          inArray(captureJobItems.itemId, ids),
        ),
      )
      .orderBy(captureJobItems.position)
    const issues = await reconcileCaptureIssues(db, recordedIssues)
    if (
      issues.length !== new Set(ids).size ||
      issues.some(
        (i) => !i.issue || i.issue.resolvedAt || i.status === 'captured',
      )
    )
      throw new LibraryInputError('Select affected objects from this report.')
    return mutateCaptureQueue(
      db,
      'queue-capture',
      {
        ids: issues.map((i) => i.itemId),
        refresh: true,
        pacingEnabled: job.pacingEnabled,
        videoOnly: job.videoOnly,
        cooldownMinutes: job.cooldownMinutes,
      },
      now,
      jobId,
    )
  }
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(741922)`)
    await tx.insert(captureQueue).values({ id: 1 }).onConflictDoNothing()
    const [control] = await tx
      .select()
      .from(captureQueue)
      .where(eq(captureQueue.id, 1))
    const updateControl = (value: Partial<typeof captureQueue.$inferInsert>) =>
      tx.update(captureQueue).set(value).where(eq(captureQueue.id, 1))
    if (action === 'queue-pause') {
      if (control.paused && control.stopCategory !== 'manual') return
      await updateControl({
        paused: 1,
        stopReason: 'Paused by you.',
        stopCategory: 'manual',
      })
      return
    }
    if (action === 'queue-block') {
      const { reason, detail, category } = z
        .object({
          reason: z.enum([
            'Login required',
            'Challenge or account warning',
            'Access denied or rate limited',
            'Capture failed',
          ]),
          detail: z.string().max(240).optional(),
          category: z.enum(['restriction', 'local-failure']).optional(),
        })
        .strict()
        .parse(raw)
      await updateControl({
        paused: 1,
        stopReason: detail || reason,
        stopCategory: category ?? 'restriction',
      })
      return
    }
    if (
      ['queue-resume', 'queue-resume-now', 'queue-skip-wait'].includes(action)
    ) {
      const lock = await tx.execute(
        sql`select pg_try_advisory_xact_lock(741920) as acquired`,
      )
      if (!lock.rows[0]?.acquired)
        throw new LibraryInputError(
          'A post is in flight. Wait for it to finish.',
        )
      if (
        action !== 'queue-resume' &&
        control.paused &&
        control.stopCategory !== 'manual'
      )
        throw new LibraryInputError(
          'Review this source or local failure before resuming.',
        )
      if (action === 'queue-skip-wait' && control.paused)
        throw new LibraryInputError('Resume the paused queue first.')
      if (
        action === 'queue-resume-now' &&
        (!control.paused || control.stopCategory !== 'manual')
      )
        throw new LibraryInputError('The queue is not manually paused.')
      await updateControl({
        paused: 0,
        stopReason: null,
        stopCategory: null,
        ...(action !== 'queue-resume'
          ? { nextPostAt: now, nextCollectionAt: now }
          : {}),
      })
      return
    }
    if (action === 'queue-cancel') {
      const { id } = z.object({ id: z.uuid() }).strict().parse(raw)
      const [job] = await tx
        .select()
        .from(captureJobs)
        .where(eq(captureJobs.id, id))
      if (!job || !['active', 'queued'].includes(job.status))
        throw new LibraryInputError('This job is no longer pending.')
      await tx
        .update(captureJobs)
        .set({ status: 'cancelled', finishedAt: now })
        .where(eq(captureJobs.id, id))
      if (job.status === 'active')
        await updateControl({
          nextCollectionAt: new Date(
            now.getTime() +
              (job.pacingEnabled ? job.cooldownMinutes : 0) * 60000,
          ),
        })
      return
    }
    if (action === 'queue-capture') {
      const input = queueInput.parse(raw)
      const ids = input.ids ? [...new Set(input.ids)] : undefined
      const scope =
        input.scope ??
        (ids!.length === 1
          ? `${input.videoOnly ? 'video-item' : 'item'}:${ids![0]}`
          : `${input.videoOnly ? 'video-selection' : 'selection'}:${createHash(
              'sha256',
            )
              .update([...ids!].sort().join(','))
              .digest('hex')}`)
      const [settings] = await tx.select().from(appSettings)
      const cooldownMinutes =
        input.cooldownMinutes ??
        preferencesInput.parse(settings?.preferences ?? {}).capturePauseMinutes
      const [existing] = await tx
        .select()
        .from(captureJobs)
        .where(
          and(
            eq(captureJobs.scope, scope),
            sql`${captureJobs.status} IN ('queued','active')`,
          ),
        )
      if (existing) {
        if (input.refresh && !existing.forceRefresh)
          await tx
            .update(captureJobs)
            .set({ forceRefresh: true })
            .where(eq(captureJobs.id, existing.id))
        const [count] = await tx
          .select({ total: sql<number>`count(*)::int` })
          .from(captureJobItems)
          .where(eq(captureJobItems.jobId, existing.id))
        return {
          id: existing.id,
          duplicate: true,
          total: count.total,
          excluded: ids ? Math.max(0, ids.length - count.total) : 0,
        }
      }
      const openJobs = await tx
        .select({ id: captureJobs.id })
        .from(captureJobs)
        .where(sql`${captureJobs.status} IN ('queued','active')`)
        .limit(100)
      if (openJobs.length >= 100)
        throw new LibraryInputError(
          'The queue already has 100 pending collections.',
        )
      let name = ids
        ? `Refresh ${ids.length} selected posts`
        : scope === 'all'
          ? 'All items'
          : 'Unfiled'
      const singleItem = scope.startsWith('item:') ? scope.slice(5) : undefined
      if (singleItem) {
        const [item] = await tx
          .select()
          .from(savedItems)
          .where(eq(savedItems.id, singleItem))
        if (!item || item.deletedAt)
          throw new LibraryInputError('Saved post not found.')
        name = 'Selected post'
      }
      if (!ids && !singleItem && scope !== 'all' && scope !== 'unfiled') {
        const [folder] = await tx
          .select()
          .from(collections)
          .where(eq(collections.id, scope))
          .for('key share')
        if (!folder) throw new LibraryInputError('Collection no longer exists.')
        name = folder.name
      }
      const items = await tx
        .select({ id: savedItems.id })
        .from(savedItems)
        .where(
          and(
            input.videoOnly
              ? missingInstagramVideo()
              : input.refresh
                ? undefined
                : ne(savedItems.archiveStatus, 'archived'),
            sql`${savedItems.deletedAt} IS NULL`,
            eq(savedItems.source, 'instagram'),
            ids
              ? inArray(savedItems.id, ids)
              : singleItem
                ? eq(savedItems.id, singleItem)
                : scope === 'all'
                  ? undefined
                  : scope === 'unfiled'
                    ? sql`not exists(select 1 from item_collections where item_id = ${savedItems.id})`
                    : sql`exists(select 1 from item_collections where item_id = ${savedItems.id} and collection_id = ${scope}::uuid)`,
          ),
        )
        .orderBy(...libraryItemOrder(input.sort))
        .limit(251)
      if (!items.length)
        throw new LibraryInputError(
          input.videoOnly
            ? 'None of the selected posts still need a video.'
            : input.refresh
              ? 'No eligible Instagram posts to refresh.'
              : 'No posts need capture in this collection.',
        )
      if (items.length > 250)
        throw new LibraryInputError(
          'Capture up to 250 posts in a collection at a time. Split this collection first.',
        )
      if (ids) {
        const positions = new Map(ids.map((id, position) => [id, position]))
        items.sort((a, b) => positions.get(a.id)! - positions.get(b.id)!)
      }
      const excluded = ids ? ids.length - items.length : 0
      if (input.videoOnly)
        name = `Download missing videos for ${items.length} posts`
      else if (excluded)
        name = `Refresh ${items.length} posts (${ids!.length} selected)`
      const [job] = await tx
        .insert(captureJobs)
        .values({
          scope,
          retryOf,
          name,
          cooldownMinutes,
          forceRefresh: input.refresh,
          videoOnly: input.videoOnly,
          pacingEnabled: input.pacingEnabled,
        })
        .returning()
      await tx.insert(captureJobItems).values(
        items.map((item, position) => ({
          jobId: job.id,
          itemId: item.id,
          position,
        })),
      )
      return { id: job.id, duplicate: false, total: items.length, excluded }
    }
    if (action === 'queue-next') {
      if (control.paused)
        throw new LibraryInputError(
          'Queue is paused. Review the stop reason before resuming.',
        )
      let [job] = await tx
        .select()
        .from(captureJobs)
        .where(eq(captureJobs.status, 'active'))
        .limit(1)
      if (!job) {
        if (control.nextCollectionAt && now < control.nextCollectionAt)
          throw new LibraryInputError(
            'The collection pause has not finished yet.',
          )
        const [next] = await tx
          .select()
          .from(captureJobs)
          .where(eq(captureJobs.status, 'queued'))
          .orderBy(asc(captureJobs.createdAt), asc(captureJobs.id))
          .limit(1)
        if (!next) throw new LibraryInputError('No collection is queued.')
        job = next
        await tx
          .update(captureJobs)
          .set({ status: 'active', startedAt: now })
          .where(eq(captureJobs.id, job.id))
      }
      const [awaiting] = await tx
        .select()
        .from(captureJobItems)
        .where(
          and(
            eq(captureJobItems.jobId, job.id),
            eq(captureJobItems.status, 'awaiting_capture'),
          ),
        )
        .limit(1)
      if (awaiting) return { itemId: awaiting.itemId }
      if (control.nextPostAt && now < control.nextPostAt)
        throw new LibraryInputError(
          'Wait for the configured object pause before continuing.',
        )
      const [next] = await tx
        .select()
        .from(captureJobItems)
        .where(
          and(
            eq(captureJobItems.jobId, job.id),
            eq(captureJobItems.status, 'queued'),
          ),
        )
        .orderBy(asc(captureJobItems.position))
        .limit(1)
      if (!next) {
        await tx
          .update(captureJobs)
          .set({ status: 'completed', finishedAt: now })
          .where(eq(captureJobs.id, job.id))
        await updateControl({
          nextCollectionAt: new Date(
            now.getTime() +
              (job.pacingEnabled ? job.cooldownMinutes : 0) * 60000,
          ),
        })
        return { completed: true }
      }
      await tx
        .update(captureJobItems)
        .set({ status: 'awaiting_capture' })
        .where(
          and(
            eq(captureJobItems.jobId, job.id),
            eq(captureJobItems.itemId, next.itemId),
          ),
        )
      return { itemId: next.itemId }
    }
    if (action === 'queue-finish-post') {
      const { jobId, itemId, outcome, issue } = z
        .object({
          jobId: z.uuid(),
          itemId: z.uuid(),
          outcome: z.enum(['captured', 'skipped']),
          issue: z
            .object({
              category: z.string().max(40),
              reason: z.string().max(240),
              recovery: z.enum(['images', 'video', 'review']),
              recordedAt: z.string(),
            })
            .nullable()
            .optional(),
        })
        .strict()
        .parse(raw)
      const [job] = await tx
        .select()
        .from(captureJobs)
        .where(eq(captureJobs.id, jobId))
      const [item] = await tx
        .select()
        .from(captureJobItems)
        .where(
          and(
            eq(captureJobItems.jobId, jobId),
            eq(captureJobItems.itemId, itemId),
            eq(captureJobItems.status, 'awaiting_capture'),
          ),
        )
      if (!job || !['active', 'cancelled'].includes(job.status) || !item)
        throw new LibraryInputError(
          'This post is no longer the active capture.',
        )
      if (outcome === 'captured') {
        const [asset] = await tx
          .select({ id: archivedAssets.id })
          .from(archivedAssets)
          .where(eq(archivedAssets.itemId, itemId))
          .limit(1)
        if (!asset)
          throw new LibraryInputError(
            'Attach media in Details before confirming capture, or skip this post.',
          )
      }
      await tx
        .update(captureJobItems)
        .set({
          status: outcome,
          issue:
            issue === null
              ? null
              : (issue ??
                (outcome === 'skipped'
                  ? {
                      ...captureIssue(undefined),
                      category: 'incomplete',
                      reason: 'Skipped by user or removed object.',
                      recovery: 'images',
                    }
                  : item.issue
                    ? { ...item.issue, resolvedAt: now.toISOString() }
                    : null)),
        })
        .where(
          and(
            eq(captureJobItems.jobId, jobId),
            eq(captureJobItems.itemId, itemId),
          ),
        )
      if (job.status === 'cancelled') return
      const [pending] = await tx
        .select()
        .from(captureJobItems)
        .where(
          and(
            eq(captureJobItems.jobId, jobId),
            eq(captureJobItems.status, 'queued'),
          ),
        )
        .limit(1)
      const [settings] = await tx.select().from(appSettings)
      const pause = job.pacingEnabled
        ? delaySeconds(
            preferencesInput.parse(settings?.preferences ?? {}).postDelay,
          )
        : 0
      await updateControl({
        nextPostAt: new Date(now.getTime() + pause * 1000),
        ...(!pending
          ? {
              nextCollectionAt: new Date(
                now.getTime() +
                  (job.pacingEnabled ? job.cooldownMinutes : 0) * 60000,
              ),
            }
          : {}),
      })
      if (!pending)
        await tx
          .update(captureJobs)
          .set({ status: 'completed', finishedAt: now })
          .where(eq(captureJobs.id, jobId))
      return
    }
    throw new LibraryInputError('Unknown queue action.')
  })
}
