import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { PostMetadata } from './post-metadata'
import { MoreHorizontal, ExternalLink } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { BrowserCapture } from './browser-capture'
import { RecordPost } from './record-post'
import { libraryRequest } from './api'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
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
  disabledAt: string | null
  disabledReason: string | null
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
  onHashtag,
}: {
  item: LinkItem
  onHashtag: (tag: string, mode: 'exact' | 'similar') => void
  onClose: () => void
  onExpired: () => void
  onMatch: (id: string) => void
}) {
  const [assets, setAssets] = useState<Asset[]>([])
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
        data-object-id={item.id}
        className="max-w-[calc(100vw_-_2rem)] sm:max-w-3xl max-h-[90dvh] overflow-hidden p-0 flex flex-col gap-0"
        showCloseButton={!busy}
      >
        <DialogHeader className="shrink-0 border-b px-6 py-5 pr-12">
          <p className="text-xs text-muted-foreground">Author</p>
          <div className="flex items-center justify-between gap-3">
            <DialogTitle
              className="min-w-0 truncate"
              title={item.creator || 'Unknown author'}
            >
              {item.creator
                ? `@${item.creator.replace(/^@/, '')}`
                : 'Unknown author'}
            </DialogTitle>
            {!item.canonicalUrl.startsWith('https://local.invalid/') && (
              <Button
                variant="link"
                className="shrink-0"
                nativeButton={false}
                role="link"
                render={
                  <a
                    href={item.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                Original post <ExternalLink data-icon="inline-end" />
              </Button>
            )}
          </div>
          <DialogDescription className="sr-only">
            Saved post description, hashtags, media and capture tools.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-6 py-5 flex flex-col gap-6">
          <PostMetadata item={item} onHashtag={onHashtag} />
          <Separator />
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
            <section
              aria-label="Archived media"
              className="flex flex-col gap-3"
            >
              <h3 className="font-medium">Media</h3>
              {assets.length ? (
                <ol className="flex flex-col gap-4">
                  {assets.map((asset, index) => (
                    <li
                      key={asset.id}
                      data-object-id={asset.id}
                      className="flex flex-col gap-2"
                    >
                      {asset.disabledAt && (
                        <p className="text-sm text-muted-foreground">
                          Disabled ·{' '}
                          {asset.disabledReason === 'superseded-preview'
                            ? 'Replaced by full CDN images'
                            : asset.disabledReason === 'owner-archived'
                              ? 'Archived'
                              : 'Hidden by owner'}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm">
                          {asset.mimeType.startsWith('video/')
                            ? 'Video'
                            : 'Image'}{' '}
                          {index + 1}
                        </p>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="self-end"
                                aria-label={`Manage capture ${index + 1}`}
                              />
                            }
                          >
                            <MoreHorizontal />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuGroup>
                              {(['active', 'hidden', 'archived'] as const).map(
                                (visibility) => (
                                  <DropdownMenuItem
                                    key={visibility}
                                    onClick={async () => {
                                      try {
                                        await libraryRequest('', {
                                          action: 'asset-edit',
                                          input: { id: asset.id, visibility },
                                        })
                                        setRevision((r) => r + 1)
                                      } catch (e) {
                                        setError((e as Error).message)
                                      }
                                    }}
                                  >
                                    {visibility === 'active'
                                      ? 'Restore to gallery'
                                      : visibility === 'hidden'
                                        ? 'Hide capture'
                                        : 'Archive capture'}
                                  </DropdownMenuItem>
                                ),
                              )}
                            </DropdownMenuGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      {asset.mimeType.startsWith('video/') ? (
                        <video
                          className="max-h-96 w-full rounded-lg"
                          controls
                          preload="none"
                          src={`/api/media?asset=${asset.id}${asset.disabledAt ? '&includeDisabled=1' : ''}`}
                        />
                      ) : (
                        <img
                          className="max-h-96 w-full rounded-lg object-contain"
                          loading="lazy"
                          src={`/api/media?asset=${asset.id}${asset.disabledAt ? '&includeDisabled=1' : ''}`}
                          alt={
                            asset.altText ||
                            item.altText ||
                            `Archived image ${index + 1}`
                          }
                        />
                      )}
                      <a
                        className="text-sm underline underline-offset-4"
                        href={`/api/media?asset=${asset.id}${asset.disabledAt ? '&includeDisabled=1' : ''}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open media {index + 1}
                      </a>
                      <details>
                        <summary className="cursor-pointer text-sm font-medium">
                          Media settings
                        </summary>
                        <div className="mt-3 flex flex-col gap-4">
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
                                  if (e.target.value === (asset.altText ?? ''))
                                    return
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
                              disabled={busy}
                              onClick={() => onMatch(asset.id)}
                            >
                              Match colors in this image
                            </Button>
                          )}
                        </div>
                      </details>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No active captures. Enable capture management to view hidden
                  or archived files.
                </p>
              )}
            </section>
          )}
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
                        ? 'Video-only · requires a saved video file'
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
