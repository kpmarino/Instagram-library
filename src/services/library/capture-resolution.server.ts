import { and, eq, inArray, sql } from 'drizzle-orm'
import { archivedAssets, captureJobItems, captureJobs } from '../../db/schema'
import type { getDb } from '../../db/client.server'
import { isUncroppedInstagramMediaUrl } from '../../domain/media/source-info'
type IssueRow = Pick<
  typeof captureJobItems.$inferSelect,
  'itemId' | 'status' | 'issue'
>

// Reconcile the read view, preserving the original run and its issue evidence.
export async function reconcileCaptureIssues<T extends IssueRow>(
  db: ReturnType<typeof getDb>,
  rows: T[],
): Promise<T[]> {
  const ids = [
    ...new Set(
      rows
        .filter(
          (row) =>
            row.issue && !row.issue.resolvedAt && row.status !== 'captured',
        )
        .map((row) => row.itemId),
    ),
  ]
  if (!ids.length) return rows
  const assets = await db
    .select()
    .from(archivedAssets)
    .where(
      and(
        inArray(archivedAssets.itemId, ids),
        sql`${archivedAssets.disabledAt} IS NULL`,
        sql`${archivedAssets.byteSize} > 0`,
      ),
    )
  const successes = await db
    .select({
      itemId: captureJobItems.itemId,
      at: sql<string>`max(coalesce(${captureJobs.finishedAt}, ${captureJobs.startedAt}, ${captureJobs.createdAt}))`,
    })
    .from(captureJobItems)
    .innerJoin(captureJobs, eq(captureJobs.id, captureJobItems.jobId))
    .where(
      and(
        inArray(captureJobItems.itemId, ids),
        eq(captureJobItems.status, 'captured'),
      ),
    )
    .groupBy(captureJobItems.itemId)
  const completed = new Map(
    successes.map((row) => [row.itemId, new Date(row.at).getTime()]),
  )
  return rows.map((row) => {
    if (!row.issue || row.issue.resolvedAt || row.status === 'captured')
      return row
    const since = Date.parse(row.issue.recordedAt)
    if (!Number.isFinite(since)) return row
    const own = assets.filter((asset) => asset.itemId === row.itemId)
    const videos = own.filter((asset) => asset.mimeType.startsWith('video/'))
    const fullImages = own.filter(
      (asset) =>
        asset.mimeType.startsWith('image/') &&
        asset.role === 'source-image' &&
        isUncroppedInstagramMediaUrl(asset.originalUrl ?? ''),
    )
    const suitable =
      row.issue.recovery === 'video'
        ? videos
        : row.issue.recovery === 'images'
          ? fullImages
          : [...videos, ...fullImages]
    if (!suitable.length) return row
    const laterSuccess = completed.get(row.itemId) ?? 0
    const videoAdded =
      row.issue.recovery === 'video'
        ? Math.max(0, ...videos.map((asset) => asset.createdAt.getTime()))
        : 0
    const resolved = Math.max(laterSuccess, videoAdded)
    return resolved > since
      ? {
          ...row,
          issue: { ...row.issue, resolvedAt: new Date(resolved).toISOString() },
        }
      : row
  })
}
