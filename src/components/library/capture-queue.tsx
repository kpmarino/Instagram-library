import { Checkbox } from '@/components/ui/checkbox'
import { FieldLabel } from '@/components/ui/field'
import { useEffect, useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { CapturePauseField } from './capture-pause-field'
import { capturePauseInput } from '@/domain/settings/capture'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card'
import { libraryRequest, ApiError } from './api'
type CaptureJob = {
  id: string
  name: string
  status: string
  total: number
  done: number
  cooldownMinutes: number
  createdAt: string
}
type QueueState = {
  cooldownMinutes: number
  control: {
    paused: number
    stopReason: string | null
    nextCollectionAt: string | null
    nextPostAt: string | null
  }
  jobs: CaptureJob[]
  history: CaptureJob[]
  current: { title: string | null; canonicalUrl: string } | null
}
export function CaptureQueue({
  pacingEnabled,
  onPacingChange,
  scope,
  name,
  onExpired,
  onCaptured,
}: {
  pacingEnabled: boolean
  onPacingChange: (value: boolean) => void
  scope: string
  name: string
  onExpired: () => void
  onCaptured: () => void
}) {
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
        const progress = result.jobs.map((j) => `${j.id}:${j.done}`).join('|')
        if (previousProgress && previousProgress !== progress) onCaptured()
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
  return (
    <Card>
      <CardHeader>
        <CardTitle>Media capture queue</CardTitle>
        <CardDescription>
          Unattended capture of public Instagram previews. One post at a time;
          full carousel access may be unavailable.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={busy || !queue || dirty.current}
            onClick={() =>
              mutate('queue-capture', {
                scope,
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
              await mutate('settings-save', { capturePauseMinutes: minutes })
            }}
          >
            Save pause
          </Button>
        )}
        <p className="text-sm text-muted-foreground">
          New links are saved immediately. Start capture queues the selected
          collection. Object pauses follow Settings → Media capture; collection
          pauses begin when the current collection finishes. A running capture
          may finish after Pause.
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
              onClick={() => mutate('queue-resume')}
            >
              Resume after review
            </Button>
          </div>
        ) : pending.length ? (
          <div className="flex flex-wrap items-center gap-3">
            <p role="status" className="text-sm">
              {queue?.current
                ? `Capturing: ${queue.current.title || queue.current.canonicalUrl}`
                : remainingSeconds
                  ? `Next capture in about ${remainingSeconds < 60 ? `${remainingSeconds} seconds` : `${Math.ceil(remainingSeconds / 60)} minutes`}.`
                  : 'Waiting for the capture worker.'}
            </p>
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
            No collections waiting. The worker makes no Instagram requests while
            the queue is empty.
          </p>
        )}
        {!!visibleJobs.length && (
          <ul
            className="flex max-h-48 flex-col gap-2 overflow-y-auto"
            aria-label="Current capture log"
          >
            {[...visibleJobs].reverse().map((job) => (
              <li
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span>
                  {job.name} · {job.done}/{job.total} processed · {job.status}
                </span>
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
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            Capture activity log
          </summary>
          <p className="mt-2 text-sm text-muted-foreground">
            The 100 most recent completed or cancelled captures. Starting a new
            capture clears older results from the current log; history is
            retained.
          </p>
          {queue?.history.length ? (
            <ul
              aria-label="Capture activity history"
              className="mt-3 flex max-h-64 flex-col gap-2 overflow-y-auto overscroll-contain text-sm"
            >
              {queue.history.map((job) => (
                <li key={job.id}>
                  <span>
                    {job.name} · {job.done}/{job.total} processed · {job.status}
                  </span>
                  <time
                    dateTime={job.createdAt}
                    className="block text-xs text-muted-foreground"
                  >
                    Queued {new Date(job.createdAt).toLocaleString()}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              No past captures.
            </p>
          )}
        </details>
      </CardContent>
    </Card>
  )
}
