import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldLabel, FieldDescription } from '@/components/ui/field'
import type { readMetadataSettings } from '@/services/metadata/properties.server'
import { MetadataPropertyEditor } from './metadata-property-editor'
import { PropertyTypeSelect, typeLabel } from './property-type-select'
import { libraryRequest } from './api'
export type MetadataSettingsView = Awaited<
  ReturnType<typeof readMetadataSettings>
>
type Pending = {
  action: string
  input: Record<string, unknown>
  message: string
}
export function MetadataSettings({
  collectionId,
  collectionTypeId,
  page = 'metadata',
}: {
  collectionId?: string
  collectionTypeId?: string
  page?: 'general' | 'metadata'
}) {
  const [data, setData] = useState<MetadataSettingsView | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false)
  const [typeIds, setTypeIds] = useState<string[]>([]),
    [hashtags, setHashtags] = useState(''),
    [defaultType, setDefaultType] = useState(''),
    [paletteIds, setPaletteIds] = useState<string[]>([])
  const [revision, setRevision] = useState(0),
    [pending, setPending] = useState<Pending | null>(null)
  const params = new URLSearchParams({
    view: 'metadata-settings',
    ...(collectionId ? { collectionId } : {}),
    ...(collectionTypeId ? { collectionTypeId } : {}),
  })
  const query = `?${params}`
  useEffect(() => {
    const controller = new AbortController()
    setData(null)
    setError('')
    setNotice('')
    setPending(null)
    libraryRequest(query, undefined, controller.signal)
      .then((result: MetadataSettingsView) => {
        if (controller.signal.aborted) return
        setData(result)
        setTypeIds(result.typeIds)
        setHashtags(
          result.collection?.hashtags.map((t) => `#${t}`).join(' ') ?? '',
        )
        setDefaultType(
          collectionId
            ? (result.collection?.metadataDefaultType ?? '')
            : result.globalDefaultType,
        )
        setPaletteIds(result.paletteIds)
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message)
      })
    return () => controller.abort()
  }, [query, page])
  async function save(action: string, input: Record<string, unknown>) {
    setBusy(true)
    setError('')
    setNotice('')
    setPending(null)
    try {
      const result = await libraryRequest('', { action, input })
      if (result.requiresConfirmation) {
        setPending({ action, input, message: result.message })
        return
      }
      const updated: MetadataSettingsView = await libraryRequest(query)
      setData(updated)
      if (action.startsWith('metadata-property-')) setRevision((x) => x + 1)
      setNotice('Saved.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save settings.')
    } finally {
      setBusy(false)
    }
  }
  if (!data)
    return (
      <p role={error ? 'alert' : 'status'}>{error || 'Loading settings…'}</p>
    )
  const toggle = (values: string[], id: string, checked: boolean) =>
    checked ? [...values, id] : values.filter((x) => x !== id)
  const general = page === 'general' && !!collectionId
  return (
    <Card className="metadata-settings">
      <CardHeader>
        <CardTitle>
          {data.collection?.name ?? data.collectionType?.name ?? 'Metadata'}
        </CardTitle>
        <CardDescription>
          {general
            ? 'General'
            : data.collectionType
              ? 'Type metadata'
              : 'Metadata'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {general ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void save('collection-settings-save', {
                collectionId,
                typeIds,
                hashtags: hashtags
                  .split(/[\s,]+/)
                  .map((t) => t.replace(/^#/, ''))
                  .filter(Boolean),
                paletteIds,
              })
            }}
          >
            <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
              <Field>
                <FieldLabel id="collection-types-label">
                  Collection types
                </FieldLabel>
                <div
                  role="group"
                  aria-labelledby="collection-types-label"
                  className="flex flex-wrap gap-x-5 gap-y-1"
                >
                  {data.collectionTypes.map((type) => (
                    <label
                      className="flex min-h-9 items-center gap-2 text-sm"
                      key={type.id}
                    >
                      <input
                        type="checkbox"
                        checked={typeIds.includes(type.id)}
                        onChange={(e) =>
                          setTypeIds(toggle(typeIds, type.id, e.target.checked))
                        }
                      />
                      {type.name}
                    </label>
                  ))}
                </div>
                <FieldDescription>
                  Types share their metadata with this collection.{' '}
                  <Link
                    to="/settings"
                    search={{ section: 'collection-types' }}
                    className="underline"
                  >
                    Manage types
                  </Link>
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="collection-hashtags">Hashtags</FieldLabel>
                <Input
                  id="collection-hashtags"
                  value={hashtags}
                  onChange={(e) => setHashtags(e.target.value)}
                  placeholder="#nails #gel"
                  maxLength={8000}
                />
                <FieldDescription>
                  Separate hashtags with spaces or commas.
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel id="associated-palettes-label">
                  Associated palettes
                </FieldLabel>
                <div
                  role="group"
                  aria-labelledby="associated-palettes-label"
                  className="grid max-h-56 gap-x-4 gap-y-1 overflow-y-auto sm:grid-cols-2"
                >
                  {data.palettes.map((palette) => (
                    <label
                      key={palette.id}
                      className="flex min-h-9 items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={paletteIds.includes(palette.id)}
                        onChange={(e) =>
                          setPaletteIds(
                            toggle(paletteIds, palette.id, e.target.checked),
                          )
                        }
                      />
                      {palette.name}
                    </label>
                  ))}
                </div>
                {!data.palettes.length && (
                  <FieldDescription>
                    No palettes yet.{' '}
                    <Link
                      to="/settings"
                      search={{ section: 'colors' }}
                      className="underline"
                    >
                      Colors &amp; sets
                    </Link>
                  </FieldDescription>
                )}
              </Field>
              <div className="flex justify-end">
                <Button type="submit">{busy ? 'Saving…' : 'Save'}</Button>
              </div>
            </fieldset>
          </form>
        ) : (
          <>
            {!collectionTypeId ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void save('metadata-default-save', {
                    ...(collectionId ? { collectionId } : {}),
                    type: defaultType || null,
                  })
                }}
              >
                <fieldset disabled={busy} className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-end gap-3">
                    <Field className="w-56 max-w-full">
                      <FieldLabel htmlFor="metadata-default-type">
                        Default property type
                      </FieldLabel>
                      <PropertyTypeSelect
                        id="metadata-default-type"
                        value={defaultType}
                        onChange={setDefaultType}
                        inherited={
                          collectionId ? data.globalDefaultType : undefined
                        }
                      />
                    </Field>
                    <Button type="submit" variant="outline">
                      Save
                    </Button>
                  </div>
                  <FieldDescription>
                    New properties only. Existing types stay unchanged.
                  </FieldDescription>
                </fieldset>
              </form>
            ) : (
              <p className="metadata-help text-sm">
                New properties default to {typeLabel(data.globalDefaultType)}.
              </p>
            )}
            <MetadataPropertyEditor
              key={revision}
              focusAfterSave={revision > 0}
              data={data}
              collectionId={collectionId}
              collectionTypeId={collectionTypeId}
              busy={busy}
              onSave={save}
              onEdit={() => {
                setPending(null)
                setError('')
                setNotice('')
              }}
            />
            {collectionId && (
              <p className="metadata-help text-sm">
                Inherited from global settings and selected collection types.{' '}
                <Link
                  to="/settings"
                  search={{ section: 'metadata' }}
                  className="underline"
                >
                  Global metadata
                </Link>
              </p>
            )}
          </>
        )}
        {pending && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-lg border p-3 text-sm"
          >
            <p>{pending.message}</p>
            <div className="flex gap-2">
              <Button
                disabled={busy}
                onClick={() =>
                  void save(pending.action, {
                    ...pending.input,
                    confirmImpact: true,
                  })
                }
              >
                Apply
              </Button>
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setPending(null)}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm">
            {notice}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
