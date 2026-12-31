import { useId, useState, useRef } from 'react'
import { CalendarDays } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel, FieldError } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { postDateRangeInput, type PostDateRange } from '@/domain/items/browsing'

export function PostDateFilter({
  value,
  onChange,
  disabled,
}: {
  value: PostDateRange
  onChange: (value: PostDateRange) => void
  disabled?: boolean
}) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState('single')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [error, setError] = useState('')
  const active = !!(value.from || value.to)
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          ref={trigger}
          variant="outline"
          disabled={disabled}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={() => {
            if (!open) {
              setFrom(value.from)
              setTo(value.to)
              setMode(
                value.from && value.to && value.from !== value.to
                  ? 'range'
                  : 'single',
              )
              setError('')
            }
            setOpen(!open)
          }}
        >
          <CalendarDays />
          {active
            ? `Posted · ${value.from}${value.to !== value.from ? ` to ${value.to}` : ''}`
            : 'Post date · Any date'}
        </Button>
        {active && (
          <Button
            variant="ghost"
            onClick={() => {
              onChange({ from: '', to: '' })
              setFrom('')
              setTo('')
              setError('')
            }}
          >
            Clear date filter
          </Button>
        )}
      </div>
      {open && (
        <form
          id={`${id}-panel`}
          aria-label="Filter by original post date"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              close()
            }
          }}
          className="flex flex-col gap-3 rounded-lg border p-3"
          onSubmit={(event) => {
            event.preventDefault()
            const result = postDateRangeInput.safeParse({
              from,
              to: mode === 'single' ? from : to,
            })
            if (!result.success || !from || (mode === 'range' && !to)) {
              setError(
                result.success
                  ? 'Choose a date for each field.'
                  : 'Choose valid dates. End date must be on or after start date.',
              )
              return
            }
            onChange(result.data)
            setError('')
            close()
          }}
        >
          <p className="text-xs text-muted-foreground">
            Original Instagram post date. Posts without a known date are
            excluded when a date filter is applied.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <Field className="w-full sm:w-36">
              <FieldLabel htmlFor={`${id}-mode`}>Date filter</FieldLabel>
              <NativeSelect
                id={`${id}-mode`}
                className="w-full"
                value={mode}
                onChange={(event) => {
                  setMode(event.target.value)
                  setError('')
                }}
              >
                <NativeSelectOption value="single">
                  Single date
                </NativeSelectOption>
                <NativeSelectOption value="range">
                  Date range
                </NativeSelectOption>
              </NativeSelect>
            </Field>
            <Field className="w-full min-w-0 sm:w-48">
              <FieldLabel htmlFor={`${id}-from`}>
                {mode === 'single' ? 'Post date' : 'Start date'}
              </FieldLabel>
              <Input
                id={`${id}-from`}
                type="date"
                min="0001-01-01"
                max="9999-12-31"
                required
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </Field>
            {mode === 'range' && (
              <Field className="w-full min-w-0 sm:w-48">
                <FieldLabel htmlFor={`${id}-to`}>End date</FieldLabel>
                <Input
                  id={`${id}-to`}
                  type="date"
                  min={from || '0001-01-01'}
                  max="9999-12-31"
                  required
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </Field>
            )}
            <Button type="submit">Apply dates</Button>
            <Button variant="ghost" type="button" onClick={close}>
              Cancel
            </Button>
          </div>
          {error && <FieldError>{error}</FieldError>}
        </form>
      )}
    </div>
  )
}
