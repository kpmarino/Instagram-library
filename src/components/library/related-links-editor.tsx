import { useId, useRef } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Field,
  FieldDescription,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { RelatedLink } from '@/domain/items/related-links'

export type RelatedLinkRow = RelatedLink & { key: number }

export function RelatedLinksEditor({
  rows,
  onChange,
  disabled,
}: {
  rows: RelatedLinkRow[]
  onChange: (rows: RelatedLinkRow[]) => void
  disabled: boolean
}) {
  const id = useId()
  const nextKey = useRef(rows.length)
  const focusKey = useRef<number>(null)
  const addButton = useRef<HTMLButtonElement>(null)

  function addLink() {
    const key = nextKey.current++
    focusKey.current = key
    onChange([...rows, { key, url: '', label: '', showInQuickView: false }])
  }

  function editLink(key: number, patch: Partial<RelatedLink>) {
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  }

  return (
    <FieldSet disabled={disabled} aria-describedby={`${id}-help`}>
      <FieldLegend>Related links</FieldLegend>
      <FieldDescription id={`${id}-help`}>
        Add websites, stores, or social profiles. You can show one link in Quick
        View.
      </FieldDescription>
      {rows.length > 0 && (
        <ul className="flex flex-col gap-3">
          {rows.map((row, index) => {
            const rowId = `${id}-${row.key}`
            return (
              <li
                key={row.key}
                className="grid min-w-0 gap-3 rounded-lg border p-3"
              >
                <Field>
                  <FieldLabel htmlFor={`${rowId}-url`}>
                    Link {index + 1} URL
                  </FieldLabel>
                  <Input
                    id={`${rowId}-url`}
                    type="url"
                    required
                    maxLength={4096}
                    placeholder="https://example.com"
                    value={row.url}
                    ref={(input) => {
                      if (input && row.key === focusKey.current) {
                        focusKey.current = null
                        input.focus()
                      }
                    }}
                    onChange={(event) =>
                      editLink(row.key, { url: event.target.value })
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor={`${rowId}-label`}>
                    Label (optional)
                  </FieldLabel>
                  <Input
                    id={`${rowId}-label`}
                    maxLength={100}
                    placeholder="Store"
                    value={row.label}
                    onChange={(event) =>
                      editLink(row.key, { label: event.target.value })
                    }
                  />
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <FieldLabel
                    htmlFor={`${rowId}-quick-view`}
                    className="min-h-8 cursor-pointer items-center"
                  >
                    <Checkbox
                      id={`${rowId}-quick-view`}
                      checked={row.showInQuickView}
                      onCheckedChange={(checked) =>
                        onChange(
                          rows.map((entry) => ({
                            ...entry,
                            showInQuickView: entry.key === row.key && checked,
                          })),
                        )
                      }
                    />
                    Show in Quick View
                  </FieldLabel>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove link ${index + 1}`}
                    onClick={() => {
                      onChange(rows.filter((entry) => entry.key !== row.key))
                      addButton.current?.focus()
                    }}
                  >
                    <Trash2 /> Remove
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <Button
        ref={addButton}
        type="button"
        variant="outline"
        className="self-start"
        onClick={addLink}
      >
        <Plus /> Add link
      </Button>
    </FieldSet>
  )
}
