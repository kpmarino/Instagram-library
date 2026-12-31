import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { FieldGroup, Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Spinner } from '@/components/ui/spinner'
import { libraryRequest, ApiError } from './api'
import type { MediaSlide } from './gallery-media-slider'
import type { RelatedLink } from '@/domain/items/related-links'
import { RelatedLinksEditor, type RelatedLinkRow } from './related-links-editor'

export type LinkItem = {
  groupKey?: string | null
  postDate?: string | null
  contentType?: string | null
  mediaClassification?: string | null
  id: string
  title: string | null
  notes: string | null
  canonicalUrl: string
  relatedLinks?: RelatedLink[]
  creator?: string | null
  caption?: string | null
  archiveStatus?: string
  previewAssetId?: string | null
  mediaSlides?: MediaSlide[]
  collections?: { id: string; name: string }[]
  hashtags?: string[]
  assetCount?: number
  videoCount?: number
  favorite?: boolean
  pinned?: boolean
  workflow?: string
  altText?: string | null
  manualHashtags?: string[]
  metadataOverrides?: Record<string, unknown>
  sourceCreator?: string | null
  sourceCaption?: string | null
  sourceMetadata?: Record<string, unknown>
  updatedAt?: string
  savedAt: string
}
export function LinkDialog({
  item,
  onClose,
  onSaved,
  onExpired,
  inline = false,
  onBusy,
}: {
  item: LinkItem | null
  inline?: boolean
  onBusy?: (busy: boolean) => void
  onClose: () => void
  onSaved: (created: boolean) => void | Promise<void>
  onExpired: () => void
}) {
  const [url, setUrl] = useState(item?.canonicalUrl ?? '')
  const [title, setTitle] = useState(item?.title ?? '')
  const [notes, setNotes] = useState(item?.notes ?? '')
  const [relatedLinkRows, setRelatedLinkRows] = useState<RelatedLinkRow[]>(() =>
    (item?.relatedLinks ?? []).map((link, key) => ({ ...link, key })),
  )
  const [linksEdited, setLinksEdited] = useState(false)
  const [creator, setCreator] = useState(item?.creator ?? '')
  const [caption, setCaption] = useState(item?.caption ?? '')
  const [hashtags, setHashtags] = useState(
    (item?.manualHashtags ?? []).join(' '),
  )
  const [altText, setAltText] = useState(item?.altText ?? '')
  const [metadata, setMetadata] = useState(
    JSON.stringify(
      Object.fromEntries(
        Object.entries(item?.metadataOverrides ?? {}).filter(
          ([k]) => !['caption', 'creator'].includes(k),
        ),
      ),
      null,
      2,
    ),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    onBusy?.(true)
    try {
      const result = await libraryRequest('', {
        action: item ? 'items-bulk' : 'capture',
        input: item
          ? {
              ids: [item.id],
              kind: 'edit',
              patch: {
                title,
                notes,
                relatedLinks: linksEdited
                  ? relatedLinkRows.map(({ url, label, showInQuickView }) => ({
                      url,
                      label,
                      showInQuickView,
                    }))
                  : undefined,
                creator,
                caption,
                hashtags,
                tagMode: 'replace',
                altText,
                metadata: JSON.parse(metadata),
                metadataMode: 'replace',
              },
            }
          : { url, title, notes },
      })
      await onSaved(item ? true : result.created)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onExpired()
      else
        setError(
          e instanceof SyntaxError
            ? 'Custom metadata must be a valid JSON object.'
            : e instanceof Error
              ? e.message
              : 'Unable to save link.',
        )
    } finally {
      setBusy(false)
      onBusy?.(false)
    }
  }
  const form = (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <fieldset disabled={busy} className="min-w-0">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="url">URL</FieldLabel>
            <Input
              id="url"
              type="url"
              required
              maxLength={4096}
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={busy || !!item}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="title">Title (optional)</FieldLabel>
            <Input
              id="title"
              autoFocus={inline}
              maxLength={500}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={busy}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="notes">Notes (optional)</FieldLabel>
            <Textarea
              id="notes"
              maxLength={20000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={busy}
              className="max-h-64"
            />
          </Field>
          {item && (
            <>
              <RelatedLinksEditor
                rows={relatedLinkRows}
                disabled={busy}
                onChange={(rows) => {
                  setRelatedLinkRows(rows)
                  setLinksEdited(true)
                }}
              />
              <Field>
                <FieldLabel htmlFor="edit-creator">Creator</FieldLabel>
                <Input
                  id="edit-creator"
                  value={creator}
                  onChange={(e) => setCreator(e.target.value)}
                  maxLength={500}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="edit-caption">Caption</FieldLabel>
                <Textarea
                  id="edit-caption"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={20000}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="edit-hashtags">Your hashtags</FieldLabel>
                <Input
                  id="edit-hashtags"
                  value={hashtags}
                  onChange={(e) => setHashtags(e.target.value)}
                  maxLength={8000}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="edit-alt">Alt text</FieldLabel>
                <Textarea
                  id="edit-alt"
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  maxLength={2000}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setAltText(
                      `Archived image for ${title || creator || 'saved post'}. ${caption.slice(0, 500)}`,
                    )
                  }
                >
                  Draft from caption (review before saving)
                </Button>
              </Field>
              <Field>
                <FieldLabel htmlFor="edit-metadata">
                  Custom metadata (JSON object)
                </FieldLabel>
                <Textarea
                  id="edit-metadata"
                  value={metadata}
                  onChange={(e) => setMetadata(e.target.value)}
                  maxLength={10000}
                />
              </Field>
              <details>
                <summary>Captured source metadata (original)</summary>
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap">
                  {JSON.stringify(item.sourceMetadata ?? {}, null, 2)}
                </pre>
              </details>
            </>
          )}
        </FieldGroup>
      </fieldset>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy && <Spinner data-icon="inline-start" />}
          {item ? 'Save changes' : 'Save link'}
        </Button>
      </div>
    </form>
  )
  if (inline) return <div className="metadata-editor">{form}</div>
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent
        className="sm:max-w-lg max-h-[90dvh] overflow-y-auto"
        showCloseButton={!busy}
      >
        <DialogHeader>
          <DialogTitle>{item ? 'Edit post' : 'Add link'}</DialogTitle>
          <DialogDescription>
            {item
              ? 'Edit annotations, hashtags and source display fields. Captured source originals are preserved.'
              : 'Save a URL and your own notes. Media is not downloaded.'}
          </DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  )
}
