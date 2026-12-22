import { useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Pencil, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel } from '@/components/ui/field'
import type { PropertyDefinition } from '@/domain/metadata/properties'
import type { MetadataSettingsView } from './metadata-settings'
import { PropertyTypeSelect, typeLabel } from './property-type-select'

// Owns property-definition editing; collection settings keep their separate draft.
export function MetadataPropertyEditor({
  data,
  collectionId,
  busy,
  onSave,
  onEdit,
  defaultChanged,
}: {
  data: MetadataSettingsView
  collectionId?: string
  busy: boolean
  onSave: (action: string, input: Record<string, unknown>) => Promise<void>
  onEdit: () => void
  defaultChanged: boolean
}) {
  const [key, setKey] = useState(''),
    [type, setType] = useState(''),
    [editing, setEditing] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  function edit(definition: PropertyDefinition) {
    setKey(definition.key)
    setType(definition.type)
    setEditing(true)
    onEdit()
    nameRef.current?.focus()
  }
  return (
    <section
      id="collection-metadata"
      aria-labelledby="metadata-properties-heading"
      className="flex flex-col gap-4 border-t pt-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="metadata-properties-heading" className="text-lg font-semibold">
          Metadata properties
        </h2>
        {collectionId && (
          <Link
            to="/settings"
            search={{ section: 'metadata' }}
            className="text-sm text-muted-foreground underline"
          >
            Edit global metadata settings
          </Link>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {collectionId
          ? 'Global properties are inherited. Override a property here to change its type for this collection.'
          : 'Property names match the keys in existing custom metadata. Types determine input controls and validation.'}
      </p>
      {data.definitions.length ? (
        <div className="divide-y rounded-lg border">
          {data.definitions.map((definition) => (
            <div
              key={definition.key}
              className="flex flex-wrap items-center justify-between gap-2 p-3"
            >
              <div className="min-w-0">
                <p className="break-words text-sm font-medium">
                  {definition.key}
                </p>
                <p className="text-sm text-muted-foreground">
                  {typeLabel(definition.type)} ·{' '}
                  {definition.collectionId ? 'Collection' : 'Global'}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => edit(definition)}
                >
                  <Pencil className="size-3.5" />
                  {collectionId && !definition.collectionId
                    ? 'Override'
                    : 'Edit'}
                </Button>
                {definition.collectionId &&
                  data.globalDefinitions.some(
                    (x) => x.key === definition.key,
                  ) && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Use global definition for ${definition.key}`}
                      title="Use global definition"
                      disabled={busy}
                      onClick={() =>
                        void onSave('metadata-property-inherit', {
                          collectionId,
                          key: definition.key,
                        })
                      }
                    >
                      <RotateCcw className="size-4" />
                    </Button>
                  )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          No properties defined yet. Existing custom metadata is preserved.
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void onSave('metadata-property-save', {
            collectionId: collectionId ?? null,
            key,
            type: type || data.effectiveDefaultType,
          })
        }}
      >
        <fieldset
          disabled={busy}
          className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,1fr)_auto] sm:items-end"
        >
          <Field>
            <FieldLabel htmlFor="property-key">Property name</FieldLabel>
            <Input
              ref={nameRef}
              id="property-key"
              required
              maxLength={80}
              value={key}
              readOnly={editing}
              onChange={(e) => {
                setKey(e.target.value)
                onEdit()
              }}
              placeholder="e.g. Technique"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="property-type">Type</FieldLabel>
            <PropertyTypeSelect
              id="property-type"
              value={type}
              onChange={(value) => {
                setType(value)
                onEdit()
              }}
              inherited={data.effectiveDefaultType}
              label="Use default"
            />
          </Field>
          <Button type="submit">
            {editing ? 'Save property' : 'Add property'}
          </Button>
        </fieldset>
        {editing && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => {
              setKey('')
              setType('')
              setEditing(false)
              onEdit()
            }}
          >
            Cancel edit
          </Button>
        )}
        {defaultChanged && (
          <p className="mt-2 text-sm text-muted-foreground">
            Save the default above before using it for a new property.
          </p>
        )}
      </form>
    </section>
  )
}
