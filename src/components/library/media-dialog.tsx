import { Separator } from '@/components/ui/separator'
import { getPostHeading, PostMetadata } from './post-metadata'
import { ExternalLink, Pencil } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { BrowserCapture } from './browser-capture'
import { RecordPost } from './record-post'
import { ApiError, libraryRequest } from './api'
import {
  MediaSlider,
  isVideo,
  mediaUrl,
  videoFirst,
  type MediaSlide,
} from './media-slider'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
import { LinkDialog, type LinkItem } from './link-dialog'

type Asset = MediaSlide & {
  disabledReason: string | null
  workflow: string
}

function assetVisibility(asset: Asset) {
  if (!asset.disabledAt) return 'active'
  return asset.disabledReason === 'owner-archived' ? 'archived' : 'hidden'
}
export function MediaDialog({
  item: originalItem,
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
  const [updatedItem, setUpdatedItem] = useState<LinkItem>()
  const item = updatedItem ?? originalItem
  const [editingPost, setEditingPost] = useState(false)
  const [editingAsset, setEditingAsset] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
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
        setAssets(
          videoFirst(
            (data.assets as Asset[]).filter(
              (asset) => isVideo(asset) || asset.mimeType.startsWith('image/'),
            ),
          ),
        )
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
  const active = assets.find((asset) => asset.id === activeId) ?? assets[0]
  const poster = assets.find((asset) => asset.id === item.previewAssetId)
  const { heading, creator } = getPostHeading(item)
  const quickViewLink = item.relatedLinks?.find((link) => link.showInQuickView)

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy && !editingPost) onClose()
      }}
    >
      <DialogContent
        data-object-id={item.id}
        className="flex max-h-[92dvh] w-[calc(100%-1rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:w-[calc(100%-2rem)] sm:max-w-5xl"
        showCloseButton={!busy}
      >
        <DialogHeader className="shrink-0 flex-row items-center justify-between gap-3 border-b px-4 py-3 pr-12 sm:px-6 sm:pr-14">
          <div className="min-w-0">
            <DialogTitle
              className="truncate text-base leading-tight sm:text-lg"
              title={heading}
            >
              {heading}
            </DialogTitle>
            {creator && creator !== heading && (
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {creator}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => setEditingPost(true)}
          >
            <Pencil /> Edit
          </Button>
          <DialogDescription className="sr-only">
            Browse archived media and read saved post details.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain lg:grid lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.53fr)] lg:overflow-hidden">
          <div className="min-w-0 bg-muted/35 lg:self-start">
            {loading && !active ? (
              <div
                className="flex h-[min(58dvh,40rem)] items-center justify-center gap-2 text-muted-foreground"
                role="status"
              >
                <Spinner /> Loading media…
              </div>
            ) : (
              <MediaSlider
                slides={assets}
                activeId={activeId}
                onSlideChange={(id) => {
                  setActiveId(id)
                  setEditingAsset(null)
                }}
                label="Archived media"
                fallbackAlt={item.altText}
                emptyLabel={error ? 'Media unavailable' : 'No archived media'}
                variant="dialog"
                poster={poster && mediaUrl(poster)}
              />
            )}
          </div>
          <div className="flex min-h-0 min-w-0 flex-col gap-5 border-t p-4 sm:p-6 lg:overflow-y-auto lg:overscroll-contain lg:border-l lg:border-t-0">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2 justify-self-start"
                  onClick={() => {
                    setError('')
                    setRevision((r) => r + 1)
                  }}
                >
                  Refresh media
                </Button>
              </Alert>
            )}
            {notice && (
              <p role="status" className="text-sm">
                {notice}
              </p>
            )}
            <PostMetadata item={item} onHashtag={onHashtag} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {!item.canonicalUrl.startsWith('https://local.invalid/') && (
                <a
                  href={item.canonicalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
                >
                  Original post{' '}
                  <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
              )}
              {quickViewLink && (
                <a
                  href={quickViewLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-w-0 items-center gap-1.5 underline-offset-4 hover:underline"
                >
                  <span className="break-all">
                    {quickViewLink.label || new URL(quickViewLink.url).hostname}
                  </span>
                  <ExternalLink
                    aria-hidden="true"
                    className="size-3.5 shrink-0"
                  />
                </a>
              )}
              {active && (
                <a
                  href={mediaUrl(active)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
                >
                  Open {isVideo(active) ? 'video' : 'image'}{' '}
                  <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
              )}
            </div>
            {active && !isVideo(active) && !active.disabledAt && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                disabled={busy}
                onClick={() => onMatch(active.id)}
              >
                Match colors in this image
              </Button>
            )}
            <details
              open={
                typeof window !== 'undefined' &&
                new URLSearchParams(window.location.search).has('recover')
              }
              className="rounded-lg border p-3"
            >
              <summary className="cursor-pointer text-sm font-medium">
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
                    <div className="col-span-2 min-w-0">
                      <dt className="text-muted-foreground">Object ID</dt>
                      <dd className="mt-1 break-all font-mono text-xs select-all">
                        {item.id}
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
                      onCheckedChange={(checked) => {
                        setShowDisabled(!!checked)
                        setActiveId(active?.id ?? null)
                        setEditingAsset(null)
                      }}
                    />
                    Include hidden and archived files in slider
                  </FieldLabel>
                  <p className="text-sm text-muted-foreground">
                    Public-page capture may omit carousel slides or
                    original-resolution files. Browser capture can access media
                    exposed in the rendered post.
                  </p>
                </section>
                {active && (
                  <section
                    aria-label="Selected media settings"
                    className="flex flex-col gap-3"
                  >
                    {active.disabledAt && (
                      <p className="text-sm text-muted-foreground">
                        {active.disabledReason === 'superseded-preview'
                          ? 'Replaced by full CDN images'
                          : assetVisibility(active) === 'archived'
                            ? 'Archived file'
                            : 'Hidden file'}
                      </p>
                    )}
                    {editingAsset === active.id ? (
                      <form
                        className="flex flex-col gap-3"
                        onSubmit={async (event) => {
                          event.preventDefault()
                          const fields = new FormData(event.currentTarget)
                          const visibility = fields.get('visibility')
                          setBusy(true)
                          setError('')
                          try {
                            await libraryRequest('', {
                              action: 'asset-edit',
                              input: {
                                id: active.id,
                                altText: fields.get('altText'),
                                workflow: fields.get('workflow'),
                                ...(visibility === assetVisibility(active)
                                  ? {}
                                  : { visibility }),
                              },
                            })
                            setEditingAsset(null)
                            setNotice('Media settings saved.')
                            setRevision((r) => r + 1)
                          } catch (e) {
                            if (e instanceof ApiError && e.status === 401)
                              onExpired()
                            else setError((e as Error).message)
                          } finally {
                            setBusy(false)
                          }
                        }}
                      >
                        <FieldGroup>
                          <Field>
                            <FieldLabel htmlFor="capture-visibility">
                              Visibility
                            </FieldLabel>
                            <NativeSelect
                              name="visibility"
                              id="capture-visibility"
                              defaultValue={assetVisibility(active)}
                              disabled={busy}
                            >
                              <NativeSelectOption value="active">
                                Show in gallery
                              </NativeSelectOption>
                              <NativeSelectOption value="hidden">
                                Hidden
                              </NativeSelectOption>
                              <NativeSelectOption value="archived">
                                Archived
                              </NativeSelectOption>
                            </NativeSelect>
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="capture-workflow">
                              Media status
                            </FieldLabel>
                            <NativeSelect
                              name="workflow"
                              id="capture-workflow"
                              defaultValue={active.workflow}
                              disabled={busy}
                            >
                              {['new', 'done', 'used'].map((value) => (
                                <NativeSelectOption key={value} value={value}>
                                  {value}
                                </NativeSelectOption>
                              ))}
                            </NativeSelect>
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="capture-alt">
                              Media alt text
                            </FieldLabel>
                            <Input
                              name="altText"
                              id="capture-alt"
                              defaultValue={active.altText ?? ''}
                              maxLength={2000}
                              disabled={busy}
                            />
                          </Field>
                        </FieldGroup>
                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" size="sm" disabled={busy}>
                            Save media settings
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setEditingAsset(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </form>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="self-start"
                        disabled={busy || loading}
                        onClick={() => setEditingAsset(active.id)}
                      >
                        <Pencil /> Edit selected media
                      </Button>
                    )}
                  </section>
                )}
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
                        selection. Files append in the order below. Repeated
                        files are kept once.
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
                        Only enter this if you checked the entire post. Without
                        a confirmed total, the archive stays partial.
                      </FieldDescription>
                    </Field>
                  </FieldGroup>
                  {files.length > 0 && (
                    <ol
                      aria-label="Upload order"
                      className="flex flex-col gap-2"
                    >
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
        </div>
        {editingPost && (
          <LinkDialog
            item={item}
            onClose={() => setEditingPost(false)}
            onExpired={onExpired}
            onSaved={async () => {
              try {
                const result = await libraryRequest('', {
                  action: 'items-read',
                  input: { ids: [item.id] },
                })
                if (result.items[0]) setUpdatedItem(result.items[0])
                setNotice('Post updated.')
              } catch (e) {
                if (e instanceof ApiError && e.status === 401) onExpired()
                else
                  setNotice(
                    'Post saved. Reopen details to see the updated post.',
                  )
              } finally {
                setEditingPost(false)
              }
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
