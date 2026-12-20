import { useId } from 'react'
import { Field, FieldLabel, FieldDescription } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import type { Delay } from '@/domain/settings/pacing'
export function PacingField({
  label,
  value,
  onChange,
  allowOff = false,
  disabled = false,
}: {
  label: string
  value: Delay
  onChange: (value: Delay) => void
  allowOff?: boolean
  disabled?: boolean
}) {
  const id = useId()
  const number = (
    key: 'seconds' | 'minSeconds' | 'maxSeconds',
    name: string,
  ) => (
    <Field key={key}>
      <FieldLabel htmlFor={`${id}-${key}`}>{name} (seconds)</FieldLabel>
      <Input
        id={`${id}-${key}`}
        type="number"
        min={1}
        max={3600}
        step={1}
        value={Number.isNaN(value[key]) ? '' : value[key]}
        disabled={disabled}
        onChange={(e) =>
          onChange({
            ...value,
            [key]: e.target.value === '' ? NaN : Number(e.target.value),
          })
        }
      />
    </Field>
  )
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        id={id}
        value={value.mode}
        disabled={disabled}
        onChange={(e) =>
          onChange({ ...value, mode: e.target.value as Delay['mode'] })
        }
      >
        <NativeSelectOption value="fixed">Fixed pause</NativeSelectOption>
        <NativeSelectOption value="random">Random range</NativeSelectOption>
        {allowOff && <NativeSelectOption value="off">Off</NativeSelectOption>}
      </NativeSelect>
      <div className="grid gap-3 sm:grid-cols-2">
        {value.mode === 'fixed' && number('seconds', 'Pause')}
        {value.mode === 'random' && (
          <>
            {number('minSeconds', 'Minimum')}
            {number('maxSeconds', 'Maximum')}
          </>
        )}
      </div>
      <FieldDescription>
        {allowOff
          ? 'Applies only to product website/swatches requests. Off removes the extra pause; downloads remain sequential.'
          : 'Applies between queued posts after each completes. Default: 30 seconds. Collection pauses are separate.'}{' '}
        Values use whole seconds, from 1 to 3,600.
      </FieldDescription>
    </Field>
  )
}
