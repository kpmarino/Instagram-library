import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel, FieldDescription } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { libraryRequest, ApiError } from './api'
export type Collection = {
  id: string
  name: string
  count: number
  favorite?: boolean
  pinned?: boolean
}
export function CollectionPicker({
  collections,
  value,
  onChange,
  onCreated,
  onExpired,
  disabled = false,
  onBusyChange,
}: {
  collections: Collection[]
  value: string
  onChange: (id: string) => void
  onCreated: (collection: Collection) => void
  onExpired: () => void
  disabled?: boolean
  onBusyChange?: (busy: boolean) => void
}) {
  const fieldId = useId()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor={`${fieldId}-collection`}>Collection</FieldLabel>
        <NativeSelect
          id={`${fieldId}-collection`}
          aria-label="Collection"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled || busy}
          className="w-full"
        >
          <NativeSelectOption value="">Unfiled</NativeSelectOption>
          {collections.map((c) => (
            <NativeSelectOption key={c.id} value={c.id}>
              {c.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor={`${fieldId}-name`}>New collection</FieldLabel>
        <div className="flex gap-2">
          <Input
            id={`${fieldId}-name`}
            aria-label="New collection name"
            placeholder="e.g. Nails"
            maxLength={80}
            value={name}
            disabled={disabled || busy}
            aria-invalid={!!error}
            onChange={(e) => {
              setName(e.target.value)
              setError('')
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={disabled || busy || !name.trim()}
            onClick={async () => {
              setBusy(true)
              onBusyChange?.(true)
              setError('')
              try {
                const result = await libraryRequest('', {
                  action: 'create-collection',
                  input: { name },
                })
                onCreated({ ...result.collection, count: 0 })
                onChange(result.collection.id)
                setName('')
              } catch (e) {
                if (e instanceof ApiError && e.status === 401) onExpired()
                else
                  setError(
                    e instanceof Error
                      ? e.message
                      : 'Unable to create collection.',
                  )
              } finally {
                setBusy(false)
                onBusyChange?.(false)
              }
            }}
          >
            {busy ? 'Creating…' : 'Create'}
          </Button>
        </div>
        <FieldDescription>
          {error || 'Create a collection here, then select it for your links.'}
        </FieldDescription>
      </Field>
    </div>
  )
}
