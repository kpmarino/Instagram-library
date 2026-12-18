import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MoreHorizontal,
  Pencil,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { libraryRequest } from './api'
import type { LinkItem } from './link-dialog'

export type MediaAsset = {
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

function MediaFields({
  asset,
  onSaved,
  onError,
  onBusy,
}: {
  asset: MediaAsset
  onSaved: () => void
  onError: (error: unknown) => void
  onBusy: (busy: boolean) => void
}) {
  const editButton = useRef<HTMLButtonElement>(null)
  function finish() {
    setEditing(false)
  }
  const [editing, setEditing] = useState(false)
  const wasEditing = useRef(false)
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus()
    wasEditing.current = editing
  }, [editing])
  const [altText, setAltText] = useState(asset.altText ?? '')
  const [workflow, setWorkflow] = useState(asset.workflow)
  const [saving, setSaving] = useState(false)
  return editing ? (
    <form
      className="grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault()
        setSaving(true)
        onBusy(true)
        try {
          await libraryRequest('', {
            action: 'asset-edit',
            input: { id: asset.id, altText, workflow },
          })
          finish()
          onSaved()
        } catch (error) {
          onError(error)
        } finally {
          setSaving(false)
          onBusy(false)
        }
      }}
    >
      <fieldset
        disabled={saving}
        className="grid min-w-0 gap-3 sm:grid-cols-[1fr_9rem]"
      >
        <Field>
          <FieldLabel htmlFor={`alt-${asset.id}`}>Media alt text</FieldLabel>
          <Input
            autoFocus
            id={`alt-${asset.id}`}
            value={altText}
            maxLength={2000}
            onChange={(e) => setAltText(e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`state-${asset.id}`}>Media status</FieldLabel>
          <NativeSelect
            id={`state-${asset.id}`}
            value={workflow}
            onChange={(e) => setWorkflow(e.target.value)}
          >
            {['new', 'done', 'used'].map((status) => (
              <NativeSelectOption key={status} value={status}>
                {status}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={saving}
          onClick={finish}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save media'}
        </Button>
      </div>
    </form>
  ) : (
    <div className="flex items-start justify-between gap-3">
      <dl className="grid min-w-0 gap-2 text-xs text-muted-foreground">
        <div className="flex gap-2">
          <dt>Status</dt>
          <dd className="capitalize text-foreground">{asset.workflow}</dd>
          <dt className="ml-2 sr-only">Format and size</dt>
          <dd>
            {asset.mimeType.split('/')[1]?.toUpperCase()} ·{' '}
            {asset.byteSize < 1024 * 1024
              ? `${Math.max(1, Math.round(asset.byteSize / 1024))} KB`
              : `${(asset.byteSize / 1024 / 1024).toFixed(1)} MB`}
          </dd>
        </div>
        <div>
          <dt className="inline">Alt text · </dt>
          <dd className="inline break-words">{asset.altText || 'Not added'}</dd>
        </div>
      </dl>
      <Button
        ref={editButton}
        size="sm"
        variant="ghost"
        onClick={() => {
          setAltText(asset.altText ?? '')
          setWorkflow(asset.workflow)
          setEditing(true)
        }}
      >
        <Pencil />
        Edit media
      </Button>
    </div>
  )
}

export function MediaSlider({
  assets,
  preferVideo = false,
  item,
  busy,
  onSaved,
  onError,
  onBusy,
  onMatch,
}: {
  assets: MediaAsset[]
  preferVideo?: boolean
  item: LinkItem
  busy: boolean
  onSaved: () => void
  onError: (error: unknown) => void
  onBusy: (busy: boolean) => void
  onMatch: (id: string) => void
}) {
  const track = useRef<HTMLOListElement>(null)
  const firstSlide = preferVideo
    ? Math.max(
        0,
        assets.findIndex((entry) => entry.mimeType.startsWith('video/')),
      )
    : 0
  const [index, setIndex] = useState(firstSlide)
  const current = Math.min(index, Math.max(0, assets.length - 1))
  const asset = assets[current]
  const identity = assets.map((entry) => entry.id).join(',')
  useLayoutEffect(() => {
    setIndex(firstSlide)
    const node = track.current
    node?.scrollTo({ left: firstSlide * node.clientWidth, behavior: 'instant' })
  }, [identity, firstSlide])
  useEffect(() => {
    track.current?.querySelectorAll('video').forEach((video) => {
      if (video.closest('li')?.getAttribute('data-object-id') !== asset?.id)
        video.pause()
    })
  }, [asset?.id])
  function go(next: number) {
    const bounded = Math.max(0, Math.min(assets.length - 1, next))
    track.current?.scrollTo({
      left: bounded * track.current.clientWidth,
      behavior:
        window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.dataset.reduceMotion === 'true'
          ? 'instant'
          : 'smooth',
    })
  }
  if (!asset)
    return (
      <p className="rounded-xl bg-muted p-8 text-center text-sm text-muted-foreground">
        No active captures. Open Capture &amp; uploads to add media or manage
        hidden files.
      </p>
    )
  const url = `/api/media?asset=${asset.id}${asset.disabledAt ? '&includeDisabled=1' : ''}`
  return (
    <section
      aria-label="Archived media"
      aria-roledescription="carousel"
      className="min-w-0"
    >
      <ol
        ref={track}
        aria-label="Media slides"
        tabIndex={0}
        className="media-slides flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-xl bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        onScroll={(event) => {
          const node = event.currentTarget
          setIndex(Math.round(node.scrollLeft / node.clientWidth))
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget || busy) return
          if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault()
            go(current + (event.key === 'ArrowRight' ? 1 : -1))
          }
          if (event.key === 'Home' || event.key === 'End') {
            event.preventDefault()
            go(event.key === 'Home' ? 0 : assets.length - 1)
          }
        }}
      >
        {assets.map((entry, position) => {
          const src = `/api/media?asset=${entry.id}${entry.disabledAt ? '&includeDisabled=1' : ''}`
          return (
            <li
              key={entry.id}
              data-object-id={entry.id}
              aria-label={`${entry.mimeType.startsWith('video/') ? 'Video' : 'Image'} ${position + 1} of ${assets.length}`}
              aria-roledescription="slide"
              inert={position !== current}
              className="flex w-full shrink-0 snap-center items-center justify-center"
            >
              {entry.mimeType.startsWith('video/') ? (
                <video
                  className="h-[min(48dvh,30rem)] w-full object-contain"
                  controls
                  preload="metadata"
                  src={src}
                />
              ) : (
                <img
                  className="h-[min(48dvh,30rem)] w-full object-contain"
                  loading={position === 0 ? 'eager' : 'lazy'}
                  src={src}
                  alt={
                    entry.altText ||
                    item.altText ||
                    `Archived image ${position + 1}`
                  }
                />
              )}
            </li>
          )
        })}
      </ol>
      <div className="flex items-center justify-between gap-2 py-2">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Previous slide"
            disabled={busy || current === 0}
            onClick={() => go(current - 1)}
          >
            <ChevronLeft />
          </Button>
          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="min-w-16 text-center text-xs tabular-nums text-muted-foreground"
          >
            {current + 1} / {assets.length}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Next slide"
            disabled={busy || current === assets.length - 1}
            onClick={() => go(current + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="link"
            size="sm"
            nativeButton={false}
            render={<a href={url} target="_blank" rel="noopener noreferrer" />}
          >
            Open media <ExternalLink />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Manage current media"
                  disabled={busy}
                />
              }
            >
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {asset.mimeType.startsWith('image/') && (
                <DropdownMenuItem onClick={() => onMatch(asset.id)}>
                  Match colors in this image
                </DropdownMenuItem>
              )}
              {(['active', 'hidden', 'archived'] as const).map((visibility) => (
                <DropdownMenuItem
                  key={visibility}
                  onClick={async () => {
                    try {
                      await libraryRequest('', {
                        action: 'asset-edit',
                        input: { id: asset.id, visibility },
                      })
                      onSaved()
                    } catch (error) {
                      onError(error)
                    }
                  }}
                >
                  {visibility === 'active'
                    ? 'Restore to gallery'
                    : visibility === 'hidden'
                      ? 'Hide capture'
                      : 'Archive capture'}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {asset.disabledAt && (
        <p className="mb-3 text-xs text-muted-foreground">
          {asset.disabledReason === 'owner-archived'
            ? 'Archived capture'
            : asset.disabledReason === 'superseded-preview'
              ? 'Replaced by full CDN images'
              : 'Hidden capture'}
        </p>
      )}
      {preferVideo &&
        !assets.some((entry) => entry.mimeType.startsWith('video/')) && (
          <p role="status" className="mb-3 text-sm text-muted-foreground">
            No saved video is available for this post yet.
          </p>
        )}
      <MediaFields
        key={asset.id}
        asset={asset}
        onSaved={onSaved}
        onError={onError}
        onBusy={onBusy}
      />
    </section>
  )
}
