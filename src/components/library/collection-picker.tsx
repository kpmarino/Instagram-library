import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { Field, FieldLabel, FieldDescription } from '@/components/ui/field'
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
} from '@/components/ui/combobox'
import { libraryRequest, ApiError } from './api'
import {
  resolveCollectionChoice,
  unfiledCollection,
} from '@/domain/items/collection-choice'
export type Collection = {
  id: string
  name: string
  count: number
  favorite?: boolean
  pinned?: boolean
}
type Choice = { id: string; name: string; create?: boolean }
const unfiled: Choice = unfiledCollection
export type CollectionPickerHandle = { commit: () => Promise<string> }
export const CollectionPicker = forwardRef<
  CollectionPickerHandle,
  {
    collections: Collection[]
    value: string
    onChange: (id: string) => void
    onCreated: (collection: Collection) => void
    onExpired: () => void
    disabled?: boolean
    onBusyChange?: (busy: boolean) => void
  }
>(function CollectionPicker(
  {
    collections,
    value,
    onChange,
    onCreated,
    onExpired,
    disabled = false,
    onBusyChange,
  },
  ref,
) {
  const fieldId = useId()
  const [created, setCreated] = useState<Collection | null>(null)
  const choices: Choice[] = [
    unfiled,
    ...collections,
    ...(created && !collections.some((c) => c.id === created.id)
      ? [created]
      : []),
  ]
  const selected = choices.find((c) => c.id === value) ?? unfiled
  const [text, setText] = useState(selected.name)
  const draft = useRef(text)
  const selectedId = useRef(value)
  const dirty = useRef(false)
  const pending = useRef<Promise<string> | null>(null)
  const popup = useRef<HTMLDivElement>(null)
  const highlighted = useRef<Choice | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!dirty.current && !pending.current) {
      selectedId.current = value
      draft.current = selected.name
      setText(selected.name)
    }
  }, [value, selected.name])
  function choose(choice: Choice) {
    selectedId.current = choice.id
    dirty.current = false
    draft.current = choice.name
    setText(choice.name)
    setError('')
    onChange(choice.id)
  }
  function commit(): Promise<string> {
    if (pending.current) return pending.current
    if (!dirty.current) return Promise.resolve(selectedId.current)
    const name = draft.current.trim()
    const existing = resolveCollectionChoice(name, choices)
    if (existing) {
      choose(existing)
      return Promise.resolve(existing.id)
    }
    setBusy(true)
    onBusyChange?.(true)
    setError('')
    const task = libraryRequest('', {
      action: 'create-collection',
      input: { name },
    })
      .then((result) => {
        const collection: Collection = { ...result.collection, count: 0 }
        setCreated(collection)
        onCreated(collection)
        choose(collection)
        return collection.id
      })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 401) onExpired()
        setError(
          e instanceof Error
            ? e.message
            : 'Unable to save collection. Try again.',
        )
        throw e
      })
      .finally(() => {
        pending.current = null
        setBusy(false)
        onBusyChange?.(false)
      })
    pending.current = task
    return task
  }
  useImperativeHandle(ref, () => ({ commit }))
  const name = text.trim()
  const options: Choice[] =
    name && !choices.some((c) => c.name.toLowerCase() === name.toLowerCase())
      ? [...choices, { id: 'create', name, create: true }]
      : choices
  return (
    <Field
      data-invalid={!!error}
      onBlurCapture={(event) => {
        const next = event.relatedTarget
        if (
          next instanceof Node &&
          (event.currentTarget.contains(next) || popup.current?.contains(next))
        )
          return
        if (dirty.current && !disabled) void commit().catch(() => {})
      }}
    >
      <FieldLabel htmlFor={fieldId}>Collection</FieldLabel>
      <Combobox<Choice>
        items={options}
        value={selected}
        inputValue={text}
        disabled={disabled || busy}
        itemToStringLabel={(item) => item.name}
        itemToStringValue={(item) => item.id}
        isItemEqualToValue={(a, b) => a.id === b.id}
        filter={(item, query) =>
          !!item.create ||
          item.name.toLowerCase().includes(query.trim().toLowerCase())
        }
        onItemHighlighted={(item) => {
          highlighted.current = item
        }}
        onInputValueChange={(next, details) => {
          if (!['input-change', 'clear-press'].includes(details.reason)) return
          draft.current = next
          dirty.current = true
          setText(next)
          setError('')
        }}
        onValueChange={(choice) => {
          if (!choice) return
          if (choice.create) {
            draft.current = choice.name
            dirty.current = true
            void commit().catch(() => {})
          } else choose(choice)
        }}
      >
        <ComboboxInput
          id={fieldId}
          className="w-full"
          maxLength={80}
          aria-label="Collection"
          aria-invalid={!!error}
          aria-describedby={`${fieldId}-help`}
          disabled={disabled || busy}
          placeholder="Search or enter a new collection"
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              dirty.current = false
              draft.current = selected.name
              setText(selected.name)
              setError('')
            }
            if (event.key === 'Enter' && !highlighted.current) {
              event.preventDefault()
              void commit().catch(() => {})
            }
          }}
        />
        <ComboboxContent ref={popup}>
          <ComboboxList>
            {(item: Choice) => (
              <ComboboxItem key={item.id} value={item}>
                {item.create
                  ? `Create “${item.name}”`
                  : item.id
                    ? item.name
                    : 'Unfiled (no collection)'}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <FieldDescription id={`${fieldId}-help`} aria-live="polite">
        {error ? (
          <span role="alert">{error}</span>
        ) : busy ? (
          'Saving collection…'
        ) : (
          'Search or scroll to choose. A new name is saved and selected when you leave the field.'
        )}
      </FieldDescription>
    </Field>
  )
})
