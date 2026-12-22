import { useEffect, useState } from 'react'
import { Check, Pencil, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { PropertyDefinition } from '@/domain/metadata/properties'
import type { MetadataSettingsView } from './metadata-settings'
import { PropertyTypeSelect, typeLabel } from './property-type-select'

type Props = {
  data: MetadataSettingsView
  collectionId?: string
  collectionTypeId?: string
  busy: boolean
  onSave: (action: string, input: Record<string, unknown>) => Promise<void>
  focusAfterSave?: boolean
  onEdit: () => void
}
export function MetadataPropertyEditor({
  data,
  collectionId,
  collectionTypeId,
  busy,
  onSave,
  onEdit,
  focusAfterSave,
}: Props) {
  const [editing, setEditing] = useState<string | null>(null),
    [type, setType] = useState(''),
    [name, setName] = useState(''),
    [newType, setNewType] = useState('')
  const scope = {
    collectionId: collectionId ?? null,
    collectionTypeId: collectionTypeId ?? null,
  }
  useEffect(() => {
    const definition = data.definitions.find((d) => d.key === editing)
    if (definition)
      document.getElementById(`edit-type-${definition.id}`)?.focus()
  }, [editing, data.definitions])
  function isOwn(d: PropertyDefinition) {
    return (
      d.collectionId === scope.collectionId &&
      (d.collectionTypeId ?? null) === scope.collectionTypeId
    )
  }
  function source(d: PropertyDefinition) {
    return d.collectionId
      ? 'Collection'
      : d.collectionTypeId
        ? (data.collectionTypes.find((t) => t.id === d.collectionTypeId)
            ?.name ?? 'Type')
        : 'Global'
  }
  function begin(d: PropertyDefinition) {
    setEditing(d.key)
    setType(d.type)
    onEdit()
  }
  const rowClass =
    'grid grid-cols-[minmax(0,1fr)_6.5rem_4rem] items-center gap-2'
  return (
    <section
      aria-labelledby="metadata-properties-heading"
      className="flex flex-col gap-3"
    >
      <h2 id="metadata-properties-heading" className="text-base font-semibold">
        Properties
      </h2>
      <div className="divide-y rounded-lg border">
        {data.definitions.map((d) => (
          <div key={d.key} className="px-3 py-2">
            {editing === d.key ? (
              <form
                aria-label={`Edit ${d.key}`}
                className={rowClass}
                onSubmit={(e) => {
                  e.preventDefault()
                  void onSave('metadata-property-save', {
                    ...scope,
                    key: d.key,
                    type,
                  })
                }}
              >
                <Input
                  aria-label="Property name"
                  value={d.key}
                  readOnly
                  title="Names match stored metadata keys"
                  disabled={busy}
                />
                <PropertyTypeSelect
                  autoFocus
                  id={`edit-type-${d.id}`}
                  ariaLabel={`Type for ${d.key}`}
                  value={type}
                  onChange={(v) => {
                    setType(v)
                    onEdit()
                  }}
                  disabled={busy}
                />
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Save ${d.key}`}
                    disabled={busy}
                  >
                    <Check className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Cancel editing ${d.key}`}
                    disabled={busy}
                    onClick={() => {
                      setEditing(null)
                      onEdit()
                    }}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </form>
            ) : (
              <div className={rowClass}>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-medium" title={d.key}>
                    {d.key}
                  </span>
                  <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                    {source(d)}
                  </span>
                </span>
                <span className="text-sm" title={`From ${source(d)}`}>
                  {typeLabel(d.type)}
                </span>
                <div className="flex justify-end">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`${isOwn(d) ? 'Edit' : 'Override'} ${d.key}`}
                    disabled={busy}
                    onClick={() => begin(d)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  {isOwn(d) &&
                    (collectionId || collectionTypeId) &&
                    data.inheritedDefinitions.some((x) => x.key === d.key) && (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Use inherited definition for ${d.key}`}
                        disabled={busy}
                        onClick={() =>
                          void onSave('metadata-property-inherit', {
                            ...scope,
                            key: d.key,
                          })
                        }
                      >
                        <RotateCcw className="size-4" />
                      </Button>
                    )}
                </div>
              </div>
            )}
          </div>
        ))}
        <form
          aria-label="Add property"
          className={`${rowClass} p-3`}
          onSubmit={(e) => {
            e.preventDefault()
            void onSave('metadata-property-save', {
              ...scope,
              key: name,
              type: newType || data.effectiveDefaultType,
            })
          }}
        >
          <Input
            autoFocus={focusAfterSave}
            aria-label="New property name"
            required
            maxLength={80}
            placeholder="Property name"
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              onEdit()
            }}
            disabled={busy}
          />
          <PropertyTypeSelect
            id="new-property-type"
            ariaLabel="New property type"
            value={newType || data.effectiveDefaultType}
            onChange={(v) => {
              setNewType(v)
              onEdit()
            }}
            disabled={busy}
          />
          <Button type="submit" size="sm" disabled={busy}>
            Add
          </Button>
        </form>
      </div>
    </section>
  )
}
