import {
  CollectionPicker,
  type Collection,
  type CollectionPickerHandle,
} from './collection-picker'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  FieldGroup,
  Field,
  FieldLabel,
  FieldDescription,
} from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Spinner } from '@/components/ui/spinner'
import type { BulkReport } from '@/domain/items/bulk'
import {
  planBulkImport,
  runBulkImport,
  importReport,
  type ImportCheckpoint,
} from '@/domain/items/bulk-import'
import { libraryRequest, ApiError } from './api'

export function BulkDialog({
  initialCollectionId = '',
  collections,
  onCreated,
  onClose,
  onImported,
  onViewLibrary,
  onExpired,
}: {
  initialCollectionId?: string
  collections: Collection[]
  onCreated: (c: Collection) => void
  onClose: () => void
  onImported: () => void
  onViewLibrary: () => void
  onExpired: () => void
}) {
  const [collectionId, setCollectionId] = useState(initialCollectionId)
  const picker = useRef<CollectionPickerHandle>(null)
  const [text, setText] = useState('')
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const [error, setError] = useState('')
  const [report, setReport] = useState<BulkReport | null>(null)
  const [checkpoint, setCheckpoint] = useState<ImportCheckpoint | null>(null)
  const [resultPage, setResultPage] = useState(0)
  const linksField = useRef<HTMLTextAreaElement>(null)
  const wasLocked = useRef(false)
  const locked = !!checkpoint
  useEffect(() => {
    if (wasLocked.current && !locked) linksField.current?.focus()
    wasLocked.current = locked
  }, [locked])
  const { plan, validation } = useMemo(() => {
    if (!text.trim()) return { plan: null, validation: '' }
    try {
      return { plan: planBulkImport(text), validation: '' }
    } catch (e) {
      return {
        plan: null,
        validation: e instanceof Error ? e.message : 'Check your list.',
      }
    }
  }, [text])
  const count = plan?.entries.length ?? 0
  const invalid = plan?.invalid.length ?? 0
  const currentReport = useMemo(
    () => report ?? (checkpoint ? importReport(checkpoint.results) : null),
    [report, checkpoint],
  )
  const results = currentReport?.results ?? []
  const pageCount = Math.max(1, Math.ceil(results.length / 100))
  const currentPage = Math.min(resultPage, pageCount - 1)
  const labels = {
    saved: 'Saved',
    duplicate: 'Already saved',
    invalid: 'Invalid',
    failed: 'Failed',
  }
  const captureLabels = {
    queued: 'Media capture queued',
    pending: 'Media capture already queued',
    'not-needed': '',
    disabled: 'Media capture is disabled in Administration',
    review: 'Existing capture needs review in the queue report',
  }
  function revise(value: string) {
    setText(value)
    setReport(null)
    setCheckpoint(null)
    setResultPage(0)
    setError('')
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy && !creating) onClose()
      }}
    >
      <DialogContent
        className="sm:max-w-xl max-h-[90dvh] overflow-y-auto"
        showCloseButton={!busy && !creating}
      >
        <DialogHeader>
          <DialogTitle>Bulk add links</DialogTitle>
          <DialogDescription>
            Paste your extracted links, one per line. Larger lists are queued in
            blocks of up to 100. Existing titles, notes and collection
            placements are kept. New links go into your selected collection.
            Instagram media capture is queued automatically. Downloads and video
            recording continue in the media capture queue.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-5"
          onSubmit={async (event) => {
            event.preventDefault()
            if (
              running.current ||
              !picker.current ||
              !plan ||
              !plan.blocks.length
            )
              return
            running.current = true
            setBusy(true)
            setError('')
            let importStarted = false
            try {
              const resolvedCollectionId = await picker.current.commit()
              const start = checkpoint ?? {
                completed: 0,
                results: plan.invalid,
              }
              setCheckpoint(start)
              importStarted = true
              const result = await runBulkImport(
                plan,
                (blockText) =>
                  libraryRequest('', {
                    action: 'bulk-capture',
                    text: blockText,
                    collectionId: resolvedCollectionId || null,
                  }),
                setCheckpoint,
                start,
              )
              setReport(result)
              onImported()
            } catch (e) {
              if (e instanceof ApiError && e.status === 401) onExpired()
              else if (!importStarted) {
                setError(
                  'The collection could not be saved. Check the collection field and try again.',
                )
              } else {
                setError(
                  e instanceof ApiError && [400, 413].includes(e.status)
                    ? `${e.message} Completed blocks are kept. Edit the list or resume to retry the current block.`
                    : 'Import paused. Completed blocks are kept. Resume retries the current block safely, then continues the queue.',
                )
                onImported()
              }
            } finally {
              running.current = false
              setBusy(false)
            }
          }}
        >
          <CollectionPicker
            ref={picker}
            collections={collections}
            value={collectionId}
            onChange={setCollectionId}
            onCreated={onCreated}
            onExpired={onExpired}
            onBusyChange={setCreating}
            disabled={busy || !!checkpoint}
          />
          <FieldGroup>
            <Field data-invalid={!!validation}>
              <FieldLabel htmlFor="bulk-links">Links</FieldLabel>
              <Textarea
                id="bulk-links"
                ref={linksField}
                rows={7}
                className="min-h-40 max-h-64"
                value={text}
                disabled={busy || !!checkpoint}
                aria-invalid={!!validation}
                aria-describedby="bulk-help"
                onChange={(e) => revise(e.target.value)}
                placeholder={
                  'https://www.instagram.com/p/…/\nhttps://example.com/…'
                }
              />
              <FieldDescription id="bulk-help">
                Up to 10,000 links and 2,000,000 characters. Plain URLs,
                bullets, numbered lists and Markdown links are supported. Very
                long links may use smaller blocks.
              </FieldDescription>
            </Field>
          </FieldGroup>
          {validation && (
            <Alert variant="destructive">
              <AlertDescription>{validation}</AlertDescription>
            </Alert>
          )}
          {!checkpoint && plan && (
            <p role="status" className="text-sm text-muted-foreground">
              {count} entries · {count - invalid} valid · {invalid} invalid.{' '}
              {plan.blocks.length}{' '}
              {plan.blocks.length === 1 ? 'block' : 'blocks'} ready. Invalid
              entries will be skipped and listed in the results.
            </p>
          )}
          {checkpoint && plan && (
            <section
              aria-label="Import queue"
              className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3 text-sm"
            >
              <p role="status" aria-live="polite">
                {report
                  ? 'Import complete'
                  : busy
                    ? `Importing block ${Math.min(checkpoint.completed + 1, plan.blocks.length)} of ${plan.blocks.length}`
                    : `Paused at block ${Math.min(checkpoint.completed + 1, plan.blocks.length)} of ${plan.blocks.length}`}{' '}
                · {checkpoint.completed} blocks complete ·{' '}
                {plan.blocks.length - checkpoint.completed} remaining
              </p>
              <div
                role="progressbar"
                aria-label="Completed import blocks"
                aria-valuemin={0}
                aria-valuemax={plan.blocks.length}
                aria-valuenow={checkpoint.completed}
                className="h-1.5 overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full bg-primary"
                  style={{
                    width: `${(checkpoint.completed / Math.max(1, plan.blocks.length)) * 100}%`,
                  }}
                />
              </div>
              {!report && (
                <p className="text-xs text-muted-foreground">
                  Blocks run one at a time. Keep this dialog open; closing or
                  reloading discards unsent blocks. Saved links are kept.
                </p>
              )}
            </section>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {currentReport && results.length > 0 && (
            <section
              aria-label="Import results"
              className="flex flex-col gap-3"
            >
              <p className="text-sm">
                {currentReport.counts.saved} saved ·{' '}
                {currentReport.counts.duplicate} already saved ·{' '}
                {currentReport.counts.invalid} invalid ·{' '}
                {currentReport.counts.failed} failed
              </p>
              <p role="status" className="text-sm">
                {results.filter((result) => result.capture === 'queued').length}{' '}
                queued for media capture ·{' '}
                {
                  results.filter((result) => result.capture === 'pending')
                    .length
                }{' '}
                already queued. Follow downloads and recordings in the media
                capture queue. Pauses and access restrictions still apply.
              </p>
              <ol
                className="flex max-h-60 flex-col gap-3 overflow-y-auto overscroll-contain text-sm"
                tabIndex={0}
                aria-label="Per-link results"
              >
                {results
                  .slice(currentPage * 100, (currentPage + 1) * 100)
                  .map((result) => (
                    <li key={result.line} className="flex flex-col gap-1">
                      <p className="font-medium">
                        Line {result.line}: {labels[result.status]}
                      </p>
                      <p className="break-all text-muted-foreground">
                        {result.url}
                      </p>
                      {result.error && <p>{result.error}</p>}
                      {result.capture && captureLabels[result.capture] && (
                        <p>{captureLabels[result.capture]}</p>
                      )}
                    </li>
                  ))}
              </ol>
              {pageCount > 1 && (
                <nav
                  aria-label="Import result pages"
                  className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
                >
                  <span>
                    Results {currentPage * 100 + 1}–
                    {Math.min(results.length, (currentPage + 1) * 100)} of{' '}
                    {results.length}
                  </span>
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={currentPage === 0}
                      onClick={() => setResultPage(currentPage - 1)}
                    >
                      Previous results
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={currentPage === pageCount - 1}
                      onClick={() => setResultPage(currentPage + 1)}
                    >
                      Next results
                    </Button>
                  </div>
                </nav>
              )}
            </section>
          )}
          <DialogFooter>
            {checkpoint && !busy && (
              <Button
                variant="outline"
                type="button"
                onClick={() => revise(text)}
              >
                Edit list
              </Button>
            )}
            {report ? (
              <>
                {report.counts.failed > 0 && (
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() =>
                      revise(
                        report.results
                          .filter((r) => r.status === 'failed')
                          .map((r) => r.url)
                          .join('\n'),
                      )
                    }
                  >
                    Retry failed links
                  </Button>
                )}
                <Button type="button" onClick={onViewLibrary}>
                  View library
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  type="button"
                  disabled={busy || creating}
                  onClick={onClose}
                >
                  {checkpoint ? 'Close' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  disabled={busy || !!validation || count - invalid === 0}
                >
                  {busy && <Spinner data-icon="inline-start" />}
                  {busy
                    ? 'Importing…'
                    : checkpoint
                      ? 'Resume import'
                      : 'Import links'}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
