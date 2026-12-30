import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { libraryRequest } from './api'
type Status = {
  saved: boolean
  enabled: boolean
  loginOpen: boolean
  opening: boolean
  launchFailed: boolean
  canFinish: boolean
}
export function CaptureBrowserSettings() {
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [readError, setReadError] = useState('')
  async function refresh() {
    try {
      setStatus(await libraryRequest('?view=capture-browser'))
      setReadError('')
    } catch (e) {
      setReadError((e as Error).message)
    }
  }
  useEffect(() => {
    void refresh()
    const timer = setInterval(() => {
      void refresh()
    }, 4000)
    return () => clearInterval(timer)
  }, [])
  async function act(action: string, input?: unknown) {
    setBusy(true)
    setError('')
    try {
      setStatus(await libraryRequest('', { action, input }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const open = status?.opening || status?.loginOpen
  return (
    <Field>
      <FieldLabel>Instagram capture account</FieldLabel>
      <FieldDescription>
        Bulk and queued image/video capture can use an eligible Instagram
        account. Sign in once in this separate browser; the session stays on
        this computer.
      </FieldDescription>
      <p role="status" className="text-sm">
        {!status
          ? readError
            ? 'Capture browser setup unavailable.'
            : 'Checking capture browser…'
          : open
            ? 'Sign-in browser open. Finish sign-in and close that window.'
            : status.enabled
              ? 'Dedicated profile enabled. Instagram access is checked for each post.'
              : 'Using a signed-out isolated browser.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {open && status?.canFinish && (
          <Button
            type="button"
            disabled={busy || !status.loginOpen}
            onClick={() => act('capture-browser-finish')}
          >
            Finish sign-in
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={busy || !status || !!open}
          onClick={() => act('capture-browser-open')}
        >
          Open Instagram sign-in
        </Button>
        {status?.saved && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy || !!open}
            onClick={() =>
              act('capture-browser-mode', { enabled: !status.enabled })
            }
          >
            {status.enabled ? 'Use signed-out capture' : 'Use saved profile'}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setError('')
            void refresh()
          }}
        >
          Refresh browser status
        </Button>
      </div>
      <FieldDescription>
        Opening sign-in pauses the queue. When done, choose Finish sign-in, then
        resume the queue. Retry past failures in Activity log. If a capture is
        in flight, let it finish first. Mode changes save immediately for the
        next post.
      </FieldDescription>
      {status?.launchFailed && (
        <Alert variant="destructive">
          <AlertDescription>
            The sign-in browser could not finish setup. Close other
            dedicated-browser windows, check local Chrome and try again. The
            queue remains paused.
          </AlertDescription>
        </Alert>
      )}
      {(error || readError) && (
        <Alert variant="destructive">
          <AlertDescription>{error || readError}</AlertDescription>
        </Alert>
      )}
    </Field>
  )
}
