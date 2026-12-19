import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { libraryRequest } from './api'
import type { CaptureTrace } from '@/domain/media/capture-trace'
type Row = { id: string; createdAt: string; detail: string | null }
type DebugData = {
  captureTraces?: Row[]
  captureQueue?: {
    control: { paused: number | boolean; stopReason?: string | null }
    jobs: { id: string; status: string }[]
  }
}
function parse(row: Row): CaptureTrace | null {
  try {
    const x = JSON.parse(row.detail || '')
    return x.version === 1 && Array.isArray(x.events) ? x : null
  } catch {
    return null
  }
}
export function CaptureDebugLog({ initial }: { initial: DebugData }) {
  const [data, setData] = useState(initial)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function refresh() {
    setBusy(true)
    setError('')
    try {
      setData(await libraryRequest('?view=admin'))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section
      aria-labelledby="capture-debug-heading"
      className="min-w-0 space-y-3"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 id="capture-debug-heading" className="font-medium">
          Capture debugging
        </h3>
        <Button variant="outline" size="sm" disabled={busy} onClick={refresh}>
          {busy ? 'Refreshing…' : 'Refresh log'}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Latest 50 normal capture attempts. Expand an attempt to inspect checks,
        responses and source functions. Refreshing this log does not start a
        capture.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {Boolean(data.captureQueue?.control.paused) && (
        <div className="rounded-lg border p-3 text-sm">
          <p className="font-medium">Queue paused</p>
          <p className="mt-1 break-words">
            {data.captureQueue?.control.stopReason ||
              'Review the capture queue before resuming.'}
          </p>
          <p className="mt-2 text-muted-foreground">
            Older attempts have only a stop reason; detailed traces begin with
            this update.
          </p>
        </div>
      )}
      {!data.captureTraces?.length && (
        <p className="text-sm text-muted-foreground">
          No detailed attempts recorded yet.
        </p>
      )}
      {data.captureTraces?.map((row) => {
        const trace = parse(row)
        return (
          <details key={row.id} className="rounded-lg border">
            <summary className="cursor-pointer p-3 text-sm focus-visible:outline-2 focus-visible:outline-ring">
              <span className="mr-3">
                {new Date(row.createdAt).toLocaleString()}
              </span>
              <Badge variant="secondary">
                {trace?.outcome || 'Unavailable'}
              </Badge>
              <span className="ml-3 text-muted-foreground">
                Item {trace?.itemId.slice(0, 8) || 'unknown'}
              </span>
            </summary>
            <div className="min-w-0 space-y-3 border-t p-3 text-sm">
              {trace ? (
                <>
                  <p className="break-all text-muted-foreground">
                    Job {trace.jobId} · Item {trace.itemId} · Trace format v
                    {trace.version}
                  </p>
                  <ol className="space-y-3">
                    {trace.events.map((event, i) => (
                      <li key={i} className="min-w-0 border-l-2 pl-3">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-muted-foreground">
                            +{(event.elapsedMs / 1000).toFixed(2)}s
                          </span>
                          <span className="font-medium">{event.stage}</span>
                          <span>{event.outcome}</span>
                        </div>
                        <code className="block break-all text-xs text-muted-foreground">
                          src/services/media/{event.code}
                        </code>
                        <dl className="mt-1 space-y-1">
                          {Object.entries(event.details).map(([key, value]) => (
                            <div key={key} className="min-w-0">
                              <dt className="inline font-medium">{key}: </dt>
                              <dd className="inline break-words">
                                {String(value)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </li>
                    ))}
                  </ol>
                  {trace.truncated && <p>Trace limited to 100 steps.</p>}
                </>
              ) : (
                <p>Trace format unavailable.</p>
              )}
            </div>
          </details>
        )
      })}
    </section>
  )
}
