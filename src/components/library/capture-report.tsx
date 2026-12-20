import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { libraryRequest } from './api'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  filterReportRows,
  reportMediaType,
  reportRetryIds,
  type ReportMediaFilter,
} from '@/domain/media/capture-report'
export type CaptureReportRow = {
  jobId: string
  itemId: string
  position: number
  status: string
  sourceUrl: string
  contentType?: string | null
  mediaClassification?: string | null
  hasVideo?: boolean
  issue: {
    category: string
    reason: string
    recovery: 'images' | 'video' | 'review'
    recordedAt: string
    resolvedAt?: string
  } | null
}
export function CaptureReport({
  jobId,
  rows,
  finished,
}: {
  jobId: string
  rows: CaptureReportRow[]
  finished: boolean
}) {
  const affected = rows.filter((r) => r.jobId === jobId && r.issue)
  const unresolved = affected.filter(
    (row) => row.status !== 'captured' && !row.issue?.resolvedAt,
  )
  const [showResolved, setShowResolved] = useState(false)
  const [selected, setSelected] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [filter, setFilter] = useState<ReportMediaFilter>('all')
  const shown = filterReportRows(showResolved ? affected : unresolved, filter)
  const eligibleIds = reportRetryIds(shown)
  const selectedIds = selected.filter((id) => eligibleIds.includes(id))
  const allSelected =
    eligibleIds.length > 0 && selectedIds.length === eligibleIds.length
  async function retry() {
    setBusy(true)
    setMessage('')
    try {
      const result = await libraryRequest('', {
        action: 'queue-retry',
        input: { jobId, ids: selectedIds },
      })
      setMessage(
        result.duplicate
          ? 'These objects are already queued.'
          : `${result.total} objects queued in report order. Download pacing is preserved.`,
      )
      setSelected([])
      window.dispatchEvent(new Event('library-capture-queued'))
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Retry could not be queued.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <details
      className="min-w-0 w-full overflow-hidden whitespace-normal rounded-lg border"
      data-capture-report={jobId}
    >
      <summary className="cursor-pointer bg-background px-3 py-2 text-sm leading-5 font-medium">
        Run report · {unresolved.length} need attention
        {affected.length > unresolved.length &&
          ` · ${affected.length - unresolved.length} resolved`}
      </summary>
      <div className="flex flex-col">
        <div
          className="flex shrink-0 flex-wrap items-center gap-3 border-b bg-background px-3 py-3"
          role="group"
          aria-label="Report controls"
        >
          <label className="flex items-center gap-2 text-sm">
            Type
            <NativeSelect
              aria-label="Filter report by media type"
              value={filter}
              disabled={busy}
              onChange={(event) => {
                setFilter(event.target.value as ReportMediaFilter)
                setSelected([])
              }}
            >
              <NativeSelectOption value="all">All types</NativeSelectOption>
              <NativeSelectOption value="image">Images</NativeSelectOption>
              <NativeSelectOption value="video">Videos</NativeSelectOption>
              <NativeSelectOption value="unknown">Unknown</NativeSelectOption>
            </NativeSelect>
          </label>
          {affected.length > unresolved.length && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={showResolved}
                onCheckedChange={(checked) => setShowResolved(!!checked)}
              />
              Show resolved
            </label>
          )}
          {finished && (
            <>
              <label className="flex cursor-pointer items-center gap-2 py-2 text-sm">
                <Checkbox
                  aria-label="Select all shown issues"
                  disabled={busy || !eligibleIds.length}
                  checked={allSelected}
                  indeterminate={!allSelected && selectedIds.length > 0}
                  onCheckedChange={(checked) =>
                    setSelected(checked ? eligibleIds : [])
                  }
                />
                Select all
              </label>
              <Button
                variant="ghost"
                disabled={busy || !selectedIds.length}
                onClick={() => setSelected([])}
              >
                Clear selection
              </Button>
              <Button
                variant="outline"
                disabled={busy || !selectedIds.length}
                onClick={retry}
              >
                {busy ? 'Queuing…' : 'Retry selected issues'}
              </Button>
            </>
          )}
          <p
            role="status"
            aria-live="polite"
            className="text-sm text-muted-foreground"
          >
            {shown.length} shown
            {finished && ` · ${selectedIds.length} selected`}
          </p>
          {message && (
            <p role="status" className="w-full text-sm">
              {message}
            </p>
          )}
        </div>
        <div
          role="region"
          aria-label="Report issues"
          tabIndex={0}
          className="flex max-h-[60dvh] flex-col gap-3 overflow-y-auto overscroll-contain py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <p className="px-3 text-sm text-muted-foreground">
            Files already captured are retained. Retries run only when
            requested. Video covers are images; use Record video for actual
            playback.
          </p>
          <ul
            className="flex flex-col gap-3 px-3 pb-3"
            aria-label="Objects needing attention"
          >
            {shown.map((row) => (
              <li
                key={row.itemId}
                data-object-id={row.itemId}
                className="flex min-w-0 flex-col gap-2 rounded-md bg-muted/40 p-3 text-sm"
              >
                <div className="flex items-start gap-2">
                  {finished && eligibleIds.includes(row.itemId) && (
                    <Checkbox
                      aria-label={`Retry object ${row.itemId}`}
                      disabled={busy}
                      checked={selectedIds.includes(row.itemId)}
                      onCheckedChange={(checked) =>
                        setSelected((ids) =>
                          checked
                            ? [...ids, row.itemId]
                            : ids.filter((id) => id !== row.itemId),
                        )
                      }
                    />
                  )}
                  <div className="min-w-0">
                    <p className="break-all font-mono text-xs">{row.itemId}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.issue?.resolvedAt || row.status === 'captured'
                        ? 'Resolved since this run'
                        : 'Needs attention'}{' '}
                      · {reportMediaType(row)} · {row.status} ·{' '}
                      {row.issue!.category}
                    </p>
                  </div>
                </div>
                <p>{row.issue!.reason}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  <a
                    href={row.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-4"
                  >
                    Original post
                  </a>
                  <a
                    href={`/?recover=${row.itemId}`}
                    className="underline underline-offset-4"
                  >
                    {row.issue?.resolvedAt || row.status === 'captured'
                      ? 'View captures'
                      : row.issue!.recovery === 'video'
                        ? 'Record video'
                        : 'Capture & uploads'}
                  </a>
                </div>
              </li>
            ))}
          </ul>
          {!shown.length && affected.length > 0 && (
            <p className="px-3 pb-3 text-sm">
              No unresolved issues match. Enable Show resolved to inspect
              completed issues.
            </p>
          )}
          {!affected.length && (
            <p className="px-3 pb-3 text-sm">
              No recorded object issues for this run. Older captures may have
              only an admin stop log.
            </p>
          )}
        </div>
      </div>
    </details>
  )
}
