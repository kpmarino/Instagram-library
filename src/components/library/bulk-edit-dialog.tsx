import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { FieldGroup, Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Button } from '@/components/ui/button'
import { libraryRequest } from './api'
import type { Collection } from './collection-picker'
export function BulkEditDialog({
  ids,
  kind,
  collections,
  onClose,
  onSaved,
}: {
  ids: string[]
  kind: 'move' | 'edit' | 'trash'
  collections: Collection[]
  onClose: () => void
  onSaved: () => void
}) {
  const [destination, setDestination] = useState(''),
    [tags, setTags] = useState(''),
    [tagMode, setTagMode] = useState('add'),
    [field, setField] = useState('hashtags'),
    [value, setValue] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  return (
    <Dialog
      open
      onOpenChange={(x) => {
        if (!x && !busy) onClose()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {kind === 'move'
              ? 'Move selected items'
              : kind === 'trash'
                ? 'Move selected items to Trash'
                : 'Edit selected items'}
          </DialogTitle>
          <DialogDescription>
            {ids.length} selected items.{' '}
            {kind === 'trash'
              ? 'Posts and media are retained. Restore them from Settings → Trash.'
              : 'Only the chosen field changes. Source originals remain recorded.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setBusy(true)
            setError('')
            try {
              let patch: Record<string, unknown> | undefined
              if (kind === 'edit') {
                patch =
                  field === 'hashtags'
                    ? { hashtags: tags, tagMode }
                    : field === 'metadata'
                      ? { metadata: JSON.parse(value) }
                      : { [field]: value }
                if (field === 'favorite' || field === 'pinned')
                  patch = { [field]: value === 'true' }
              }
              await libraryRequest('', {
                action: 'items-bulk',
                input: {
                  ids,
                  kind,
                  ...(kind === 'move'
                    ? { collectionId: destination || null }
                    : {}),
                  ...(patch ? { patch } : {}),
                },
              })
              onSaved()
            } catch (e) {
              setError(
                e instanceof Error ? e.message : 'Unable to update items.',
              )
            } finally {
              setBusy(false)
            }
          }}
        >
          <FieldGroup>
            {kind === 'move' && (
              <Field>
                <FieldLabel htmlFor="bulk-destination">Destination</FieldLabel>
                <NativeSelect
                  id="bulk-destination"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                >
                  <NativeSelectOption value="">Unfiled</NativeSelectOption>
                  {collections.map((c) => (
                    <NativeSelectOption key={c.id} value={c.id}>
                      {c.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            )}
            {kind === 'edit' && (
              <>
                <Field>
                  <FieldLabel htmlFor="bulk-field">Field to change</FieldLabel>
                  <NativeSelect
                    id="bulk-field"
                    value={field}
                    onChange={(e) => {
                      setField(e.target.value)
                      setValue(
                        e.target.value === 'workflow'
                          ? 'new'
                          : e.target.value === 'favorite' ||
                              e.target.value === 'pinned'
                            ? 'true'
                            : '',
                      )
                    }}
                  >
                    {[
                      'hashtags',
                      'workflow',
                      'favorite',
                      'pinned',
                      'title',
                      'notes',
                      'creator',
                      'caption',
                      'altText',
                      'metadata',
                    ].map((f) => (
                      <NativeSelectOption key={f} value={f}>
                        {f === 'metadata'
                          ? 'Custom metadata (JSON)'
                          : f === 'altText'
                            ? 'Alt text'
                            : f}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
                {field === 'hashtags' ? (
                  <>
                    <Field>
                      <FieldLabel htmlFor="bulk-tags">Hashtags</FieldLabel>
                      <Input
                        id="bulk-tags"
                        value={tags}
                        onChange={(e) => setTags(e.target.value)}
                        placeholder="#nails #inspiration"
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="bulk-tag-mode">
                        Tag operation
                      </FieldLabel>
                      <NativeSelect
                        id="bulk-tag-mode"
                        value={tagMode}
                        onChange={(e) => setTagMode(e.target.value)}
                      >
                        {['add', 'replace', 'remove'].map((x) => (
                          <NativeSelectOption key={x} value={x}>
                            {x}
                          </NativeSelectOption>
                        ))}
                      </NativeSelect>
                    </Field>
                  </>
                ) : field === 'workflow' ||
                  field === 'favorite' ||
                  field === 'pinned' ? (
                  <Field>
                    <FieldLabel htmlFor="bulk-value">Value</FieldLabel>
                    <NativeSelect
                      id="bulk-value"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                    >
                      {(field === 'workflow'
                        ? ['new', 'done', 'used']
                        : ['true', 'false']
                      ).map((x) => (
                        <NativeSelectOption key={x} value={x}>
                          {x}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                ) : (
                  <Field>
                    <FieldLabel htmlFor="bulk-text-value">New value</FieldLabel>
                    <Textarea
                      id="bulk-text-value"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      maxLength={
                        field === 'caption' || field === 'notes'
                          ? 20000
                          : field === 'metadata'
                            ? 10000
                            : 2000
                      }
                      required={field === 'metadata'}
                    />
                  </Field>
                )}
              </>
            )}
          </FieldGroup>
          {error && <p role="alert">{error}</p>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={kind === 'trash' ? 'destructive' : 'default'}
              disabled={busy}
            >
              {busy
                ? 'Saving…'
                : kind === 'trash'
                  ? 'Move to Trash'
                  : 'Apply to selected items'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
