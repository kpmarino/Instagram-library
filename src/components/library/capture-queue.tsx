import { CaptureReport, type CaptureReportRow } from './capture-report'
import type { ItemSort } from '@/domain/items/sorting'
import { Link } from '@tanstack/react-router'
import { Checkbox } from '@/components/ui/checkbox'
import { FieldLabel } from '@/components/ui/field'
import { useEffect, useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { CapturePauseField } from './capture-pause-field'
import { capturePauseInput } from '@/domain/settings/capture'
import {
  Card,
  CardHeader,
  CardDescription,
  CardContent,
} from '@/components/ui/card'
import { libraryRequest, ApiError } from './api'
type CaptureJob = {
  id: string
  name: string
  status: string
  total: number
  captured: number
  attention: number
  skipped: number
  pending: number
  done: number
  cooldownMinutes: number
  createdAt: string
}
type QueueState = {
  report: CaptureReportRow[]
  cooldownMinutes: number
  control: {
    paused: number
    stopReason: string | null
    stopCategory: string | null
    nextCollectionAt: string | null
    nextPostAt: string | null
  }
  jobs: CaptureJob[]
  history: CaptureJob[]
  current: { itemId: string; canonicalUrl: string } | null
}
export function CaptureQueue({
  pacingEnabled,
  onPacingChange,
  scope,
  sort,
  onProgress,
  name,
  onExpired,
  onCaptured,
}: {
  pacingEnabled: boolean
  onPacingChange: (value: boolean) => void
  sort: ItemSort
  onProgress: (message: string) => void
  scope: string
  name: string
  onExpired: () => void
  onCaptured: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [queue, setQueue] = useState<QueueState | null>(null)
  const [minutes, setMinutes] = useState(20)
  const dirty = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [clock, setClock] = useState(Date.now())
  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let previousProgress = ''
    async function refresh() {
      try {
        const result: QueueState = await libraryRequest(
          '?view=queue',
          undefined,
          controller.signal,
        )
        if (controller.signal.aborted) return
        setQueue(result)
        if (!dirty.current) setMinutes(result.cooldownMinutes)
        setClock(Date.now())
        const progress = result.jobs
          .map((j) => `${j.id}:${j.done}:${j.attention}:${j.status}`)
          .join('|')
        if (previousProgress !== progress) onCaptured()
        const active =
          result.jobs.find((j) => j.status === 'active') ??
          result.jobs.find((j) => j.status === 'queued') ??
          result.jobs[0]
        onProgress(
          active
            ? `${active.captured} captured · ${active.attention} need attention · ${active.pending} pending · ${result.control.paused ? 'paused' : result.current ? 'capturing' : active.status}`
            : '',
        )
        previousProgress = progress
      } catch (e) {
        if (controller.signal.aborted) return
        if (e instanceof ApiError && e.status === 401) onExpired()
        else setError('Unable to read the capture queue.')
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 5000)
    }
    void refresh()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [revision])
  useEffect(() => {
    const started = () => {
      setQueue((current) =>
        current
          ? {
              ...current,
              jobs: current.jobs.filter((job) =>
                ['queued', 'active'].includes(job.status),
              ),
            }
          : current,
      )
      setRevision((value) => value + 1)
    }
    window.addEventListener('library-capture-queued', started)
    return () => window.removeEventListener('library-capture-queued', started)
  }, [])
  async function mutate(action: string, input?: unknown) {
    setBusy(true)
    setCancelling(action === 'queue-cancel')
    setError('')
    try {
      await libraryRequest('', { action, input })
      if (action === 'queue-capture') {
        onPacingChange(true)
        window.dispatchEvent(new Event('library-capture-queued'))
      }
      if (action === 'settings-save') {
        dirty.current = false
        window.dispatchEvent(new Event('library-settings-saved'))
      }
      setRevision((r) => r + 1)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onExpired()
      else
        setError(
          e instanceof Error ? e.message : 'Unable to update capture queue.',
        )
    } finally {
      setBusy(false)
      setCancelling(false)
    }
  }
  const pending =
    queue?.jobs.filter((j) => ['queued', 'active'].includes(j.status)) ?? []
  const visibleJobs = pending.length ? pending : (queue?.jobs.slice(0, 1) ?? [])
  const nextAt = pending.some((j) => j.status === 'active')
    ? queue?.control.nextPostAt
    : queue?.control.nextCollectionAt
  const remainingSeconds = nextAt
    ? Math.max(0, Math.ceil((new Date(nextAt).getTime() - clock) / 1000))
    : 0
  const active = pending.find((j) => j.status === 'active') ?? pending[0]
  return (
    <section aria-label="Media capture queue" className="rounded-lg border">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <Button
          variant="ghost"
          className="order-1 min-w-0 justify-start"
          aria-expanded={expanded}
          aria-controls="capture-queue-panel"
          onClick={() => setExpanded(!expanded)}
        >
          Media capture queue{' '}
          <span aria-hidden="true">{expanded ? '−' : '+'}</span>
        </Button>
        <span
          role="status"
          className="order-3 col-span-2 px-2 text-xs text-muted-foreground sm:order-2 sm:col-span-1"
        >
          {active
            ? `${active.captured} captured · ${active.attention} need attention · ${active.pending} pending${queue?.control.paused ? ' · paused' : ''}`
            : 'No pending captures'}
        </span>
        {active && (
          <Button
            className="order-2 shrink-0 sm:order-3"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => mutate('queue-cancel', { id: active.id })}
          >
            {cancelling ? 'Cancelling…' : 'Cancel refresh'}
          </Button>
        )}
      </div>
      {cancelling && (
        <p role="status" className="px-4 pb-3 text-sm">
          Cancelling after the current object. Captured files are retained.
        </p>
      )}
      {error && !expanded && (
        <p role="alert" className="px-4 pb-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div id="capture-queue-panel" hidden={!expanded}>
        <Card className="border-0 shadow-none">
          <CardHeader>
            <CardDescription>
              Unattended capture of public Instagram previews. One post at a
              time; full carousel access may be unavailable.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                disabled={busy || !queue || dirty.current}
                onClick={() =>
                  mutate('queue-capture', {
                    scope,
                    sort,
                    pacingEnabled,
                  })
                }
              >
                Start capture
              </Button>
              <span className="text-sm">{name}</span>
            </div>
            <FieldLabel>
              <Checkbox
                checked={pacingEnabled}
                onCheckedChange={(checked) => onPacingChange(!!checked)}
                disabled={busy}
              />
              Use download pacing
            </FieldLabel>
            <CapturePauseField
              value={minutes}
              disabled={busy || !queue}
              onChange={(value) => {
                dirty.current = true
                setMinutes(value)
              }}
            />
            {dirty.current && (
              <Button
                variant="outline"
                className="self-start"
                disabled={busy || !capturePauseInput.safeParse(minutes).success}
                onClick={async () => {
                  await mutate('settings-save', {
                    capturePauseMinutes: minutes,
                  })
                }}
              >
                Save pause
              </Button>
            )}
            <p className="text-sm text-muted-foreground">
              New links are saved immediately. Start capture queues the selected
              collection. Object pauses follow Settings → Media capture;
              collection pauses begin when the current collection finishes. A
              running capture may finish after Pause.
            </p>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {queue?.control.paused ? (
              <div className="flex flex-col gap-2">
                <p role="status" className="text-sm">
                  Stopped: {queue.control.stopReason}
                </p>
                <Button
                  className="self-start"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    mutate(
                      queue.control.stopCategory === 'manual'
                        ? 'queue-resume-now'
                        : 'queue-resume',
                    )
                  }
                >
                  {queue.control.stopCategory === 'manual'
                    ? 'Resume now'
                    : 'Resume after review'}
                </Button>
              </div>
            ) : pending.length ? (
              <div className="flex flex-wrap items-center gap-3">
                <p role="status" className="text-sm">
                  {queue?.current
                    ? `Capturing object ${queue.current.itemId}`
                    : remainingSeconds
                      ? `Next capture in about ${remainingSeconds < 60 ? `${remainingSeconds} seconds` : `${Math.ceil(remainingSeconds / 60)} minutes`}.`
                      : 'Waiting for the capture worker.'}
                </p>
                {!!remainingSeconds && !queue?.current && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => mutate('queue-skip-wait')}
                  >
                    Skip wait
                  </Button>
                )}
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => mutate('queue-pause')}
                >
                  Pause queue
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No collections waiting. The worker makes no Instagram requests
                while the queue is empty.
              </p>
            )}
            {!!visibleJobs.length && (
              <ul
                className="flex flex-col gap-2"
                aria-label="Current capture log"
              >
                {[...visibleJobs].reverse().map((job) => (
                  <li
                    key={job.id}
                    className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm [&>details]:w-full"
                  >
                    <span>
                      {job.name} · {job.captured} captured · {job.attention}{' '}
                      need attention · {job.pending} pending · {job.status}
                    </span>
                    <CaptureReport
                      jobId={job.id}
                      rows={queue?.report ?? []}
                      finished={['completed', 'cancelled'].includes(job.status)}
                    />
                    {['queued', 'active'].includes(job.status) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => mutate('queue-cancel', { id: job.id })}
                        aria-label={`Cancel capture of ${job.name}`}
                      >
                        Cancel
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <Link
              to="/settings"
              search={{ section: 'activity' }}
              className="self-start text-sm underline underline-offset-4"
            >
              View capture activity in Settings
            </Link>
          </CardContent>
        </Card>
      </div>
    </section>
  )
}
