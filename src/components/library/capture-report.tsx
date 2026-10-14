import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { libraryRequest } from './api'
export type CaptureReportRow = {
  jobId: string
  itemId: string
  position: number
  status: string
  sourceUrl: string
  issue: {
    category: string
    reason: string
    recovery: 'images' | 'video' | 'review'
    recordedAt: string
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
  const unresolved = affected.filter((row) => row.status !== 'captured')
  const [selected, setSelected] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('')
  async function retry() {
    setBusy(true)
    setMessage('')
    try {
      const result = await libraryRequest('', {
        action: 'queue-retry',
        input: { jobId, ids: selected },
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
    <details className="min-w-0 whitespace-normal rounded-lg border p-3">
      <summary className="cursor-pointer text-sm font-medium">
        Run report · {unresolved.length} need attention
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          Files already captured are retained. Retries run only when requested.
          Video covers are images; use Record video for actual playback.
        </p>
        {finished && (
          <Button
            variant="outline"
            className="self-start"
            disabled={busy || !selected.length}
            onClick={retry}
          >
            {busy ? 'Queuing…' : 'Retry selected issues'}
          </Button>
        )}
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
        <ul
          className="flex max-h-96 flex-col gap-3 overflow-y-auto overscroll-contain"
          aria-label="Objects needing attention"
        >
          {affected.map((row) => (
            <li
              key={row.itemId}
              data-object-id={row.itemId}
              className="flex min-w-0 flex-col gap-2 rounded-md bg-muted/40 p-3 text-sm"
            >
              <div className="flex items-start gap-2">
                {finished && row.status !== 'captured' && (
                  <Checkbox
                    aria-label={`Retry object ${row.itemId}`}
                    disabled={busy}
                    checked={selected.includes(row.itemId)}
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
                    {row.status} · {row.issue!.category}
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
                  {row.issue!.recovery === 'video'
                    ? 'Record video'
                    : 'Capture & uploads'}
                </a>
              </div>
            </li>
          ))}
        </ul>
        {!affected.length && (
          <p className="text-sm">
            No recorded object issues for this run. Older captures may have only
            an admin stop log.
          </p>
        )}
      </div>
    </details>
  )
}
