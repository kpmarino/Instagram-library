import { useRef, useState } from 'react'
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
  CollectionPicker,
  type Collection,
  type CollectionPickerHandle,
} from './collection-picker'
import type { LinkItem } from './link-dialog'
import { libraryRequest, ApiError } from './api'
export function CollectionDialog({
  item,
  collections,
  onCreated,
  onClose,
  onMoved,
  onExpired,
}: {
  item: LinkItem | null
  collections: Collection[]
  onCreated: (c: Collection) => void
  onClose: () => void
  onMoved: () => void
  onExpired: () => void
}) {
  const [value, setValue] = useState(item?.collections?.[0]?.id ?? '')
  const picker = useRef<CollectionPickerHandle>(null)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy && !creating) onClose()
      }}
    >
      <DialogContent showCloseButton={!busy && !creating}>
        <DialogHeader>
          <DialogTitle>
            {item ? 'Move to collection' : 'Create a collection'}
          </DialogTitle>
          <DialogDescription>
            {item
              ? 'File this post in one collection, or choose Unfiled. Its media and notes stay with it.'
              : 'Organize your library by topic, such as Nails.'}
          </DialogDescription>
        </DialogHeader>
        <CollectionPicker
          ref={picker}
          collections={collections}
          value={value}
          onChange={setValue}
          onCreated={onCreated}
          onExpired={onExpired}
          onBusyChange={setCreating}
          disabled={busy || creating}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy || (!!item && creating)}
            onClick={async () => {
              if (item) return onClose()
              if (!picker.current) return
              setBusy(true)
              setError('')
              try {
                await picker.current.commit()
                onClose()
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : 'Unable to save collection.',
                )
              } finally {
                setBusy(false)
              }
            }}
          >
            {item ? 'Cancel' : 'Done'}
          </Button>
          {item && (
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                setError('')
                try {
                  if (!picker.current) return
                  const collectionId = await picker.current.commit()
                  await libraryRequest('', {
                    action: 'move-item',
                    input: { id: item.id, collectionId: collectionId || null },
                  })
                  onMoved()
                } catch (e) {
                  if (e instanceof ApiError && e.status === 401) onExpired()
                  else
                    setError(
                      e instanceof Error ? e.message : 'Unable to move post.',
                    )
                } finally {
                  setBusy(false)
                }
              }}
            >
              {busy ? 'Moving…' : 'Move'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
