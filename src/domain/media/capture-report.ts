export type ReportMediaType = 'image' | 'video' | 'mixed' | 'unknown'
export type ReportMediaFilter = 'all' | 'image' | 'video' | 'unknown'
type MediaEvidence = {
  contentType?: string | null
  mediaClassification?: string | null
  hasVideo?: boolean
  issue: { recovery: string; resolvedAt?: string } | null
  status: string
  itemId: string
}
export function reportMediaType(row: MediaEvidence): ReportMediaType {
  if (row.contentType === 'mixed' || row.mediaClassification === 'mixed')
    return 'mixed'
  if (
    row.hasVideo ||
    row.issue?.recovery === 'video' ||
    row.contentType === 'video' ||
    ['video-only', 'video-or-mixed'].includes(row.mediaClassification ?? '')
  )
    return 'video'
  if (row.contentType === 'image' || row.mediaClassification === 'image-only')
    return 'image'
  return 'unknown'
}
export function filterReportRows<T extends MediaEvidence>(
  rows: T[],
  filter: ReportMediaFilter,
): T[] {
  return rows.filter((row) => {
    const type = reportMediaType(row)
    return (
      filter === 'all' ||
      type === filter ||
      (type === 'mixed' && (filter === 'image' || filter === 'video'))
    )
  })
}
export function reportRetryIds(rows: MediaEvidence[]) {
  return rows
    .filter(
      (row) => row.issue && !row.issue.resolvedAt && row.status !== 'captured',
    )
    .map((row) => row.itemId)
}
