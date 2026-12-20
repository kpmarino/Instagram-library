import { Separator } from '@/components/ui/separator'
import { PostMetadata } from './post-metadata'
import { Pencil } from 'lucide-react'
import { LinkDialog } from './link-dialog'
import { MediaSlider, type MediaAsset } from './media-slider'
import { Checkbox } from '@/components/ui/checkbox'
import { BrowserCapture } from './browser-capture'
import { RecordPost } from './record-post'
import { libraryRequest } from './api'
import { useEffect, useRef, useState } from 'react'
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
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Spinner } from '@/components/ui/spinner'
import type { LinkItem } from './link-dialog'
export function MediaDialog({
  item: initialItem,
  preferVideo = false,
  onClose,
  onExpired,
  onMatch,
  onHashtag,
}: {
  item: LinkItem
  preferVideo?: boolean
  onHashtag: (tag: string, mode: 'exact' | 'similar') => void
  onClose: () => void
  onExpired: () => void
  onMatch: (id: string) => void
}) {
  const [item, setItem] = useState(initialItem)
  const [editing, setEditing] = useState(false)
  const wasEditing = useRef(false)
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus()
    wasEditing.current = editing
  }, [editing])
  const editButton = useRef<HTMLButtonElement>(null)
  function finishEditing() {
    setEditing(false)
  }
  const [assets, setAssets] = useState<MediaAsset[]>([])
  const [status, setStatus] = useState('pending')
  const [showDisabled, setShowDisabled] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [expected, setExpected] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const endpoint = `/api/media?item=${item.id}${showDisabled ? '&includeDisabled=1' : ''}`
  useEffect(() => {
    const controller = new AbortController()
    fetch(endpoint, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json()
        if (response.status === 401) {
          onExpired()
          return
        }
        if (!response.ok) throw new Error(data.error || 'Unable to load media.')
        setAssets(data.assets)
        setStatus(data.status)
        setError('')
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [endpoint, revision])
  function move(index: number, direction: number) {
    setFiles((current) => {
      const next = [...current]
      ;[next[index], next[index + direction]] = [
        next[index + direction],
        next[index],
      ]
      return next
    })
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent
        data-object-id={item.id}
        className="max-w-[calc(100vw_-_1rem)] sm:max-w-3xl max-h-[90dvh] overflow-hidden p-0 flex flex-col gap-0"
        showCloseButton={!busy}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Post details</DialogTitle>
          <DialogDescription>
            Archived media, saved post metadata and capture tools.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:pt-10 sm:pb-6 flex flex-col gap-5">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>
                {error}{' '}
                <Button
                  variant="outline"
                  onClick={() => {
                    setError('')
                    setRevision((r) => r + 1)
                  }}
                >
                  Retry loading
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {notice && (
            <p role="status" className="text-sm">
              {notice}
            </p>
          )}
          {loading ? (
            <p
              role="status"
              className="py-12 text-center text-sm text-muted-foreground"
            >
              Loading media…
            </p>
          ) : (
            <MediaSlider
              assets={assets}
              preferVideo={preferVideo}
              item={item}
              busy={busy}
              onBusy={setBusy}
              onSaved={() => setRevision((r) => r + 1)}
              onError={(e) =>
                setError(
                  e instanceof Error ? e.message : 'Unable to update media.',
                )
              }
              onMatch={onMatch}
            />
          )}
          <Separator />
          <section
            aria-label="Post metadata"
            className="flex flex-col gap-4 text-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold">Post details</h3>
              {!editing && (
                <Button
                  ref={editButton}
                  disabled={busy}
                  size="sm"
                  variant="outline"
                  onClick={() => setEditing(true)}
                >
                  <Pencil />
                  Edit
                </Button>
              )}
            </div>
            {editing ? (
              <LinkDialog
                inline
                item={item}
                onBusy={setBusy}
                onClose={finishEditing}
                onExpired={onExpired}
                onSaved={async () => {
                  try {
                    const result = await libraryRequest('', {
                      action: 'items-read',
                      input: { ids: [item.id] },
                    })
                    if (result.items[0]) setItem(result.items[0])
                    finishEditing()
                    setError('')
                    setNotice('Changes saved.')
                  } catch (e) {
                    setError((e as Error).message)
                  }
                }}
              />
            ) : (
              <PostMetadata item={item} onHashtag={onHashtag} />
            )}
          </section>
          <Separator />
          <details
            open={
              typeof window !== 'undefined' &&
              new URLSearchParams(window.location.search).has('recover')
            }
            className="rounded-lg border p-4"
          >
            <summary className="cursor-pointer font-medium">
              Capture &amp; uploads
            </summary>
            <div className="mt-4 flex flex-col gap-5">
              <section
                aria-label="Capture status"
                className="flex flex-col gap-3"
              >
                <h3 className="font-medium">Capture status</h3>
                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Post type</dt>
                    <dd className="mt-1">
                      {item.mediaClassification === 'video-only'
                        ? assets.some(
                            (asset) =>
                              !asset.disabledAt &&
                              asset.mimeType.startsWith('video/'),
                          )
                          ? 'Video-only · saved video available'
                          : 'Video-only · video not saved yet'
                        : item.mediaClassification === 'mixed'
                          ? 'Mixed images and video'
                          : item.contentType === 'video'
                            ? 'Video · may include images'
                            : item.contentType === 'image'
                              ? 'Images · slide count unconfirmed'
                              : 'Not identified yet'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Files shown</dt>
                    <dd className="mt-1">{assets.length}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Completeness</dt>
                    <dd className="mt-1">
                      {loading
                        ? 'Checking…'
                        : status === 'archived'
                          ? 'Complete · count confirmed'
                          : status === 'partial'
                            ? 'Partial · total unconfirmed'
                            : status === 'pending'
                              ? 'Not captured'
                              : status}
                    </dd>
                  </div>
                </dl>
                <FieldLabel>
                  <Checkbox
                    checked={showDisabled}
                    onCheckedChange={(checked) => setShowDisabled(!!checked)}
                  />
                  Manage hidden and archived captures
                </FieldLabel>
                <p className="text-sm text-muted-foreground">
                  Public-page capture may omit carousel slides or
                  original-resolution files. Browser capture can access media
                  exposed in the rendered post.
                </p>
              </section>
              <Separator />
              {!item.canonicalUrl.startsWith('https://local.invalid/') && (
                <details
                  open={
                    typeof window !== 'undefined' &&
                    new URLSearchParams(window.location.search).has('recover')
                  }
                >
                  <summary className="cursor-pointer text-sm font-medium">
                    Capture from Instagram
                  </summary>
                  <div className="mt-4 flex flex-col gap-6">
                    <BrowserCapture itemId={item.id} />
                    <RecordPost
                      item={item}
                      onBusy={setBusy}
                      onAttached={() => {
                        setNotice('Recording attached as recorded playback.')
                        setRevision((r) => r + 1)
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setRevision((r) => r + 1)}
                    >
                      Refresh captured media
                    </Button>
                  </div>
                </details>
              )}
              <Separator />
              <h3 className="font-medium">Upload files</h3>
              <form
                className="flex flex-col gap-4"
                onSubmit={async (event) => {
                  event.preventDefault()
                  setBusy(true)
                  setError('')
                  setNotice('')
                  try {
                    const body = new FormData()
                    for (const file of files) body.append('files', file)
                    if (expected) body.append('expectedCount', expected)
                    const response = await fetch(endpoint, {
                      method: 'POST',
                      body,
                    })
                    const data = await response.json()
                    if (response.status === 401) {
                      onExpired()
                      return
                    }
                    if (!response.ok)
                      throw new Error(data.error || 'Unable to attach media.')
                    setNotice(
                      `${data.saved} attached · ${data.duplicate} already attached · ${data.failed} failed.`,
                    )
                    setFiles([])
                    setRevision((r) => r + 1)
                  } catch (e) {
                    setError(
                      e instanceof Error
                        ? e.message
                        : 'Unable to attach media.',
                    )
                    setRevision((r) => r + 1)
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="media-files">
                      Images and videos
                    </FieldLabel>
                    <Input
                      id="media-files"
                      key={revision}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm"
                      disabled={busy}
                      onChange={(e) =>
                        setFiles(Array.from(e.target.files || []))
                      }
                    />
                    <FieldDescription>
                      Up to 20 files per post, 64 MiB each and 128 MiB per
                      selection. Files append in the order below. Repeated files
                      are kept once.
                    </FieldDescription>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="media-count">
                      Total files in the original post (optional)
                    </FieldLabel>
                    <Input
                      id="media-count"
                      type="number"
                      min={1}
                      max={20}
                      value={expected}
                      disabled={busy}
                      onChange={(e) => setExpected(e.target.value)}
                    />
                    <FieldDescription>
                      Only enter this if you checked the entire post. Without a
                      confirmed total, the archive stays partial.
                    </FieldDescription>
                  </Field>
                </FieldGroup>
                {files.length > 0 && (
                  <ol aria-label="Upload order" className="flex flex-col gap-2">
                    {files.map((file, index) => (
                      <li
                        key={`${index}-${file.name}`}
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="min-w-0 break-all text-sm">
                          {index + 1}. {file.name}
                        </span>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy || index === 0}
                            onClick={() => move(index, -1)}
                            aria-label={`Move ${file.name} up`}
                          >
                            Up
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy || index === files.length - 1}
                            onClick={() => move(index, 1)}
                            aria-label={`Move ${file.name} down`}
                          >
                            Down
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                <div className="flex justify-end gap-3">
                  <Button
                    type="submit"
                    disabled={busy || !files.length || files.length > 20}
                  >
                    {busy && <Spinner data-icon="inline-start" />}
                    {busy ? 'Attaching…' : 'Attach media'}
                  </Button>
                </div>
              </form>
            </div>
          </details>
        </div>
        <DialogFooter className="mx-0 mb-0 shrink-0 border-t px-6 py-4">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onClose}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
