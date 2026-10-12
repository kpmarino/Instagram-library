import { BrowserCapture } from './browser-capture'
import { RecordPost } from './record-post'
import { libraryRequest } from './api'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { ItemDetails } from './photo-card'
import { useEffect, useState } from 'react'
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
type Asset = {
  role: string
  id: string
  mimeType: string
  position: number
  byteSize: number
  altText: string | null
  workflow: string
}
export function MediaDialog({
  item,
  onClose,
  onExpired,
  onMatch,
}: {
  item: LinkItem
  onClose: () => void
  onExpired: () => void
  onMatch: (id: string) => void
}) {
  const [assets, setAssets] = useState<Asset[]>([])
  const [status, setStatus] = useState('pending')
  const [files, setFiles] = useState<File[]>([])
  const [expected, setExpected] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const endpoint = `/api/media?item=${item.id}`
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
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
        className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto"
        showCloseButton={!busy}
      >
        <DialogHeader>
          <DialogTitle>{item.title || 'Post details'}</DialogTitle>
          <DialogDescription>
            Capture this post with the browser helper, record playback, or
            attach files you already have.
          </DialogDescription>
        </DialogHeader>
        <ItemDetails item={item} />
        {!item.canonicalUrl.startsWith('https://local.invalid/') && (
          <details>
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
          <p role="status">Loading media…</p>
        ) : (
          <section aria-label="Archived media" className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              {assets.length} files ·{' '}
              {status === 'archived'
                ? 'Complete (count confirmed by you)'
                : status === 'partial'
                  ? 'Partial / completeness unconfirmed'
                  : status}
            </p>
            {assets.length ? (
              <ol className="flex flex-col gap-4">
                {assets.map((asset, index) => (
                  <li key={asset.id} className="flex flex-col gap-2">
                    <p className="text-sm">
                      Media {index + 1}
                      {asset.role === 'recorded-playback'
                        ? ' · Recorded playback'
                        : asset.role === 'source-image'
                          ? ' · CDN image'
                          : ''}
                    </p>
                    <FieldGroup>
                      <Field>
                        <FieldLabel htmlFor={`asset-state-${asset.id}`}>
                          Image/video status
                        </FieldLabel>
                        <NativeSelect
                          id={`asset-state-${asset.id}`}
                          value={asset.workflow}
                          onChange={async (e) => {
                            try {
                              await libraryRequest('', {
                                action: 'asset-edit',
                                input: {
                                  id: asset.id,
                                  workflow: e.target.value,
                                },
                              })
                              setRevision((r) => r + 1)
                            } catch (e) {
                              setError((e as Error).message)
                            }
                          }}
                        >
                          {['new', 'done', 'used'].map((x) => (
                            <NativeSelectOption key={x} value={x}>
                              {x}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor={`asset-alt-${asset.id}`}>
                          Media alt text
                        </FieldLabel>
                        <Input
                          id={`asset-alt-${asset.id}`}
                          defaultValue={asset.altText ?? ''}
                          maxLength={2000}
                          onBlur={async (e) => {
                            if (e.target.value === (asset.altText ?? '')) return
                            try {
                              await libraryRequest('', {
                                action: 'asset-edit',
                                input: {
                                  id: asset.id,
                                  altText: e.target.value,
                                },
                              })
                              setRevision((r) => r + 1)
                            } catch (e) {
                              setError((e as Error).message)
                            }
                          }}
                        />
                      </Field>
                    </FieldGroup>
                    {asset.mimeType.startsWith('image/') && (
                      <Button
                        variant="outline"
                        onClick={() => onMatch(asset.id)}
                      >
                        Match colors in this image
                      </Button>
                    )}
                    {asset.mimeType.startsWith('video/') ? (
                      <video
                        className="max-h-96 w-full rounded-lg"
                        controls
                        preload="none"
                        src={`/api/media?asset=${asset.id}`}
                      />
                    ) : (
                      <img
                        className="max-h-96 w-full rounded-lg object-contain"
                        loading="lazy"
                        src={`/api/media?asset=${asset.id}`}
                        alt={
                          asset.altText ||
                          item.altText ||
                          `Archived image ${index + 1}`
                        }
                      />
                    )}
                    <a
                      className="text-sm underline underline-offset-4"
                      href={`/api/media?asset=${asset.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open media {index + 1}
                    </a>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">
                No files attached yet.
              </p>
            )}
          </section>
        )}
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
              const response = await fetch(endpoint, { method: 'POST', body })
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
                e instanceof Error ? e.message : 'Unable to attach media.',
              )
              setRevision((r) => r + 1)
            } finally {
              setBusy(false)
            }
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="media-files">Images and videos</FieldLabel>
              <Input
                id="media-files"
                key={revision}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm"
                disabled={busy}
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
              />
              <FieldDescription>
                Up to 20 files per post, 64 MiB each and 128 MiB per selection.
                Files append in the order below. Repeated files are kept once.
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
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              Back to library
            </Button>
            <Button
              type="submit"
              disabled={busy || !files.length || files.length > 20}
            >
              {busy && <Spinner data-icon="inline-start" />}
              {busy ? 'Attaching…' : 'Attach media'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
