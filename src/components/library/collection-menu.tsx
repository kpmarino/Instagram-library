import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Settings2, MoreHorizontalIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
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
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import type { Collection } from './collection-picker'
import { libraryRequest, ApiError } from './api'
export function CollectionMenu({
  collection,
  collections,
  onQuickAdd,
  onChanged,
  onExpired,
}: {
  collection: Collection
  collections: Collection[]
  onQuickAdd: () => void
  onChanged: (deleted?: boolean) => void
  onExpired: () => void
}) {
  const [kind, setKind] = useState<'rename' | 'delete' | 'move' | null>(null)
  const [name, setName] = useState(collection.name)
  const [destinationId, setDestinationId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(input: unknown) {
    setBusy(true)
    setError('')
    try {
      await libraryRequest('', {
        action:
          (input as { kind: string }).kind === 'favorite'
            ? 'collection-favorite'
            : 'manage-collection',
        input:
          (input as { kind: string }).kind === 'favorite'
            ? { id: collection.id, favorite: !collection.favorite }
            : input,
      })
      setKind(null)
      onChanged(kind === 'delete')
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onExpired()
      else
        setError(
          e instanceof Error ? e.message : 'Unable to update collection.',
        )
    } finally {
      setBusy(false)
    }
  }
  const choose = (next: typeof kind) => {
    setName(collection.name)
    setError('')
    setKind(next)
  }
  return (
    <>
      <Button
        nativeButton={false}
        role="link"
        variant="ghost"
        size="icon"
        aria-label={`Settings for ${collection.name}`}
        title={`Settings for ${collection.name}`}
        render={
          <Link
            to="/settings"
            search={{
              section: 'collection-general',
              collectionId: collection.id,
            }}
          />
        }
      >
        <Settings2 className="size-4" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Collection actions for ${collection.name}`}
              disabled={busy}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={() => submit({ kind: 'favorite' })}>
              {collection.favorite ? 'Remove favorite' : 'Favorite collection'}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => choose('rename')}>
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onQuickAdd}>
              Quick add links
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => choose('move')}>
              Move items…
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                submit({
                  kind: 'pin',
                  id: collection.id,
                  pinned: !collection.pinned,
                })
              }
            >
              {collection.pinned ? 'Unpin' : 'Pin'}
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              onClick={() => choose('delete')}
            >
              Delete collection
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {error && !kind && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {kind && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setKind(null)
          }}
        >
          <DialogContent showCloseButton={!busy}>
            <DialogHeader>
              <DialogTitle>
                {kind === 'rename'
                  ? 'Rename collection'
                  : kind === 'delete'
                    ? 'Delete collection'
                    : 'Move collection items'}
              </DialogTitle>
              <DialogDescription>
                {kind === 'delete'
                  ? `Delete “${collection.name}”? Only the collection group is removed. All posts and media remain in your library. Its queued capture jobs are cancelled.`
                  : kind === 'move'
                    ? `Move every post in “${collection.name}” to another collection or Unfiled. Their notes and media stay intact; this collection remains empty.`
                    : 'Update the collection name.'}
              </DialogDescription>
            </DialogHeader>
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault()
                void submit(
                  kind === 'rename'
                    ? { kind, id: collection.id, name }
                    : kind === 'move'
                      ? {
                          kind,
                          id: collection.id,
                          destinationId: destinationId || null,
                        }
                      : { kind, id: collection.id },
                )
              }}
            >
              {kind === 'rename' && (
                <FieldGroup>
                  <Field data-invalid={!!error}>
                    <FieldLabel htmlFor="collection-name">Name</FieldLabel>
                    <Input
                      id="collection-name"
                      required
                      maxLength={80}
                      value={name}
                      disabled={busy}
                      aria-invalid={!!error}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </Field>
                </FieldGroup>
              )}
              {kind === 'move' && (
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="collection-destination">
                      Destination
                    </FieldLabel>
                    <NativeSelect
                      id="collection-destination"
                      value={destinationId}
                      disabled={busy}
                      onChange={(e) => setDestinationId(e.target.value)}
                    >
                      <NativeSelectOption value="">Unfiled</NativeSelectOption>
                      {collections
                        .filter((c) => c.id !== collection.id)
                        .map((c) => (
                          <NativeSelectOption key={c.id} value={c.id}>
                            {c.name}
                          </NativeSelectOption>
                        ))}
                    </NativeSelect>
                  </Field>
                </FieldGroup>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setKind(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant={kind === 'delete' ? 'destructive' : 'default'}
                  disabled={busy || (kind === 'rename' && !name.trim())}
                >
                  {busy
                    ? 'Saving…'
                    : kind === 'delete'
                      ? 'Delete group only'
                      : kind === 'move'
                        ? 'Move items'
                        : 'Save name'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
