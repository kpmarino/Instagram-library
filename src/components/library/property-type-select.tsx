import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { propertyTypes, type PropertyType } from '@/domain/metadata/properties'
export const typeLabel = (type: PropertyType) =>
  type[0].toUpperCase() + type.slice(1)
export function PropertyTypeSelect({
  id,
  value,
  onChange,
  inherited,
  label,
  disabled,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  inherited?: PropertyType
  label?: string
  disabled?: boolean
}) {
  return (
    <NativeSelect
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
    >
      {inherited && (
        <NativeSelectOption value="">
          {label ?? 'Use global'} ({typeLabel(inherited)})
        </NativeSelectOption>
      )}
      {propertyTypes.map((type) => (
        <NativeSelectOption key={type} value={type}>
          {typeLabel(type)}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}
