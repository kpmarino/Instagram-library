import { useId, useState } from 'react'
import { Field, FieldLabel, FieldDescription } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Input } from '@/components/ui/input'
import { capturePausePresets } from '@/domain/settings/capture'
export function CapturePauseField({
  value,
  onChange,
  disabled = false,
}: {
  value: number
  onChange: (value: number) => void
  disabled?: boolean
}) {
  const id = useId()
  const [custom, setCustom] = useState(false)
  const preset = capturePausePresets.some((x) => x === value)
  return (
    <Field>
      <FieldLabel htmlFor={id}>Pause between collections</FieldLabel>
      <div className="flex items-center gap-3">
        <NativeSelect
          id={id}
          value={!custom && preset ? String(value) : 'custom'}
          disabled={disabled}
          onChange={(e) => {
            setCustom(e.target.value === 'custom')
            onChange(
              e.target.value === 'custom'
                ? preset
                  ? 45
                  : value
                : Number(e.target.value),
            )
          }}
        >
          {capturePausePresets.map((x) => (
            <NativeSelectOption key={x} value={String(x)}>
              {x} minutes{x === 20 ? ' (default)' : ''}
            </NativeSelectOption>
          ))}
          <NativeSelectOption value="custom">Custom</NativeSelectOption>
        </NativeSelect>
        {(custom || !preset) && (
          <Input
            aria-label="Custom capture pause in minutes"
            type="number"
            min={10}
            max={1440}
            step={1}
            value={Number.isNaN(value) ? '' : value}
            disabled={disabled}
            onChange={(e) =>
              onChange(e.target.value === '' ? NaN : Number(e.target.value))
            }
            className="w-28"
          />
        )}
      </div>
      <FieldDescription>
        10–1,440 whole minutes. Applies to new jobs after a collection finishes;
        existing jobs keep their pause. Object spacing is configured separately
        in Settings.
      </FieldDescription>
    </Field>
  )
}
