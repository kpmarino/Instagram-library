import { useEffect, useId, useRef, useState } from 'react'
import { Check, Pencil, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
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
  const id = useId()
  const cancelled = useRef<string | null>(null)
  const addFormId = `${id}-add`
  const scope = {
    collectionId: collectionId ?? null,
    collectionTypeId: collectionTypeId ?? null,
  }
  useEffect(() => {
    const definition = data.definitions.find((d) => d.key === editing)
    if (definition)
      document.getElementById(`${id}-type-${definition.id}`)?.focus()
    else if (cancelled.current) {
      document.getElementById(`${id}-edit-${cancelled.current}`)?.focus()
      cancelled.current = null
    }
  }, [id, editing, data.definitions])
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
  function cancel(d: PropertyDefinition) {
    cancelled.current = d.id
    setEditing(null)
    onEdit()
  }
  const ownSource = collectionId
    ? 'Collection'
    : (data.collectionType?.name ?? 'Global')
  return (
    <section
      aria-labelledby="metadata-properties-heading"
      className="flex min-w-0 flex-col gap-3"
    >
      <h2 id="metadata-properties-heading" className="text-base font-semibold">
        Properties
      </h2>
      <div
        role="region"
        aria-label="Properties table, scroll horizontally for more columns"
        tabIndex={0}
        className="overflow-x-auto rounded-lg border outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Table
          aria-labelledby="metadata-properties-heading"
          className="min-w-[28rem] table-fixed"
          containerClassName="overflow-visible"
        >
          <colgroup>
            <col />
            <col className="w-28" />
            <col className="w-24" />
            <col className="w-20" />
          </colgroup>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Property</TableHead>
              <TableHead scope="col">Type</TableHead>
              <TableHead scope="col">Source</TableHead>
              <TableHead scope="col" className="text-right">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.definitions.length === 0 && (
              <TableRow>
                <TableCell colSpan={4}>
                  <Empty>
                    <EmptyHeader>
                      <EmptyTitle>No properties yet</EmptyTitle>
                      <EmptyDescription>
                        Add a property below to define metadata.
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </TableCell>
              </TableRow>
            )}
            {data.definitions.map((d) => {
              const isEditing = editing === d.key
              const editFormId = `${id}-form-${d.id}`
              return (
                <TableRow
                  key={d.key}
                  onKeyDown={(event) => {
                    if (isEditing && event.key === 'Escape' && !busy) {
                      event.preventDefault()
                      cancel(d)
                    }
                  }}
                >
                  <TableHead
                    scope="row"
                    className="whitespace-normal break-words"
                  >
                    {isEditing ? (
                      <form
                        id={editFormId}
                        aria-label={`Edit ${d.key}`}
                        onSubmit={(e) => {
                          e.preventDefault()
                          void onSave('metadata-property-save', {
                            ...scope,
                            key: d.key,
                            type,
                          })
                        }}
                      >
                        {d.key}
                      </form>
                    ) : (
                      d.key
                    )}
                  </TableHead>
                  <TableCell>
                    {isEditing ? (
                      <FieldGroup>
                        <Field data-disabled={busy || undefined}>
                          <FieldLabel
                            className="sr-only"
                            htmlFor={`${id}-type-${d.id}`}
                          >
                            Type for {d.key}
                          </FieldLabel>
                          <PropertyTypeSelect
                            form={editFormId}
                            id={`${id}-type-${d.id}`}
                            value={type}
                            onChange={(v) => {
                              setType(v)
                              onEdit()
                            }}
                            disabled={busy}
                          />
                        </Field>
                      </FieldGroup>
                    ) : (
                      typeLabel(d.type)
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal break-words">
                    {source(d)}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      {isEditing ? (
                        <>
                          <Button
                            key="save"
                            form={editFormId}
                            type="submit"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Save ${d.key}`}
                            title={`Save ${d.key}`}
                            disabled={busy}
                          >
                            <Check />
                          </Button>
                          <Button
                            key="cancel"
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Cancel editing ${d.key}`}
                            title="Cancel editing (Escape)"
                            disabled={busy}
                            onClick={() => cancel(d)}
                          >
                            <X />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            key="edit"
                            id={`${id}-edit-${d.id}`}
                            type="button"
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`${isOwn(d) ? 'Edit' : 'Override'} ${d.key}`}
                            title={`${isOwn(d) ? 'Edit' : 'Override'} ${d.key}`}
                            disabled={busy}
                            onClick={() => begin(d)}
                          >
                            <Pencil />
                          </Button>
                          {isOwn(d) &&
                            (collectionId || collectionTypeId) &&
                            data.inheritedDefinitions.some(
                              (x) => x.key === d.key,
                            ) && (
                              <Button
                                key="inherit"
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Use inherited definition for ${d.key}`}
                                title={`Use inherited definition for ${d.key}`}
                                disabled={busy}
                                onClick={() =>
                                  void onSave('metadata-property-inherit', {
                                    ...scope,
                                    key: d.key,
                                  })
                                }
                              >
                                <RotateCcw />
                              </Button>
                            )}
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
            <TableRow>
              <TableCell>
                <form
                  id={addFormId}
                  aria-label="Add property"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void onSave('metadata-property-save', {
                      ...scope,
                      key: name,
                      type: newType || data.effectiveDefaultType,
                    })
                  }}
                >
                  <FieldGroup>
                    <Field data-disabled={busy || undefined}>
                      <FieldLabel className="sr-only" htmlFor={`${id}-name`}>
                        New property name
                      </FieldLabel>
                      <Input
                        id={`${id}-name`}
                        autoFocus={focusAfterSave}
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
                    </Field>
                  </FieldGroup>
                </form>
              </TableCell>
              <TableCell>
                <FieldGroup>
                  <Field data-disabled={busy || undefined}>
                    <FieldLabel className="sr-only" htmlFor={`${id}-new-type`}>
                      New property type
                    </FieldLabel>
                    <PropertyTypeSelect
                      form={addFormId}
                      id={`${id}-new-type`}
                      value={newType || data.effectiveDefaultType}
                      onChange={(v) => {
                        setNewType(v)
                        onEdit()
                      }}
                      disabled={busy}
                    />
                  </Field>
                </FieldGroup>
              </TableCell>
              <TableCell className="whitespace-normal break-words">
                {ownSource}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  form={addFormId}
                  type="submit"
                  size="sm"
                  disabled={busy}
                >
                  Add
                </Button>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </section>
  )
}
