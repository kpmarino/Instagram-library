import { MetadataPropertyEditor } from './metadata-property-editor'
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
import { parseLabels, type PropertyType } from '@/domain/metadata/properties'
import type { readMetadataSettings } from '@/services/metadata/properties.server'
import { PropertyTypeSelect, typeLabel } from './property-type-select'
import { libraryRequest } from './api'

export type MetadataSettingsView = Awaited<
  ReturnType<typeof readMetadataSettings>
>
type View = MetadataSettingsView
type Pending = {
  action: string
  input: Record<string, unknown>
  message: string
}
export function MetadataSettings({ collectionId }: { collectionId?: string }) {
  const [data, setData] = useState<View | null>(null)
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false)
  const [types, setTypes] = useState(''),
    [hashtags, setHashtags] = useState(''),
    [defaultType, setDefaultType] = useState('')
  const [paletteIds, setPaletteIds] = useState<string[]>([])
  const [definitionRevision, setDefinitionRevision] = useState(0)
  const [pending, setPending] = useState<Pending | null>(null)
  const query =
    '?view=metadata-settings' +
    (collectionId ? `&collectionId=${encodeURIComponent(collectionId)}` : '')
  async function load(signal?: AbortSignal) {
    const result: View = await libraryRequest(query, undefined, signal)
    if (signal?.aborted) return
    setData(result)
    setTypes(result.collection?.types.join(', ') ?? '')
    setHashtags(result.collection?.hashtags.map((t) => `#${t}`).join(' ') ?? '')
    setDefaultType(
      collectionId
        ? (result.collection?.metadataDefaultType ?? '')
        : result.globalDefaultType,
    )
    setPaletteIds(result.paletteIds)
  }
  useEffect(() => {
    const controller = new AbortController()
    setData(null)
    setError('')
    setNotice('')
    setPending(null)
    load(controller.signal).catch((e) => {
      if (!controller.signal.aborted) setError(e.message)
    })
    return () => controller.abort()
  }, [collectionId])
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
      if (action.startsWith('metadata-property-')) {
        setDefinitionRevision((value) => value + 1)
      }
      // Definition saves do not reset unsaved collection settings.
      const refreshed: View = await libraryRequest(query)
      setData(refreshed)
      setNotice(
        action === 'collection-settings-save'
          ? 'Collection settings saved.'
          : 'Metadata settings saved.',
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save settings.')
    } finally {
      setBusy(false)
    }
  }
  if (!data)
    return (
      <div aria-live="polite">
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : (
          <p>Loading metadata settings…</p>
        )}
      </div>
    )
  const inheritedType = data.globalDefaultType
  const effectiveDefault = collectionId
    ? ((defaultType || inheritedType) as PropertyType)
    : (defaultType as PropertyType)
  return (
    <Card>
      <CardHeader>
        <CardTitle>{data.collection?.name ?? 'Metadata'}</CardTitle>
        <CardDescription>
          {collectionId
            ? 'Configure this collection and its metadata.'
            : 'Define properties available across the library.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            try {
              if (collectionId)
                void save('collection-settings-save', {
                  collectionId,
                  types: parseLabels(types),
                  hashtags: hashtags
                    .split(/[\s,]+/)
                    .map((t) => t.replace(/^#/, ''))
                    .filter(Boolean),
                  defaultType: defaultType || null,
                  paletteIds,
                })
              else void save('metadata-default-save', { type: defaultType })
            } catch (e) {
              setError((e as Error).message)
            }
          }}
        >
          <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4">
            {collectionId && (
              <>
                <h2 id="collection-general" className="text-lg font-semibold">
                  General
                </h2>
                <Field>
                  <FieldLabel htmlFor="collection-types">
                    Collection types
                  </FieldLabel>
                  <Input
                    id="collection-types"
                    value={types}
                    onChange={(e) => setTypes(e.target.value)}
                    placeholder="e.g. nails, inspiration"
                    maxLength={2500}
                  />
                  <FieldDescription>
                    Separate labels with commas. A collection can have multiple
                    types.
                  </FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="collection-hashtags">
                    Hashtags
                  </FieldLabel>
                  <Input
                    id="collection-hashtags"
                    value={hashtags}
                    onChange={(e) => setHashtags(e.target.value)}
                    placeholder="#nails #gel"
                    maxLength={8000}
                  />
                  <FieldDescription>
                    Separate hashtags with spaces or commas. These will be used
                    for collection filters.
                  </FieldDescription>
                </Field>
                <Field>
                  <FieldLabel id="associated-palettes-label">
                    Associated palettes
                  </FieldLabel>
                  {data.palettes.length ? (
                    <div
                      role="group"
                      aria-labelledby="associated-palettes-label"
                      className="grid gap-2 sm:grid-cols-2"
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
                                e.target.checked
                                  ? [...paletteIds, palette.id]
                                  : paletteIds.filter(
                                      (id) => id !== palette.id,
                                    ),
                              )
                            }
                          />
                          <span className="break-words">{palette.name}</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <FieldDescription>
                      No palettes yet. Create a set in{' '}
                      <Link
                        to="/settings"
                        search={{ section: 'colors' }}
                        className="underline"
                      >
                        Colors &amp; sets
                      </Link>
                      .
                    </FieldDescription>
                  )}
                </Field>
              </>
            )}
            <Field>
              <FieldLabel htmlFor="metadata-default-type">
                Default property type
              </FieldLabel>
              <PropertyTypeSelect
                id="metadata-default-type"
                value={defaultType}
                onChange={setDefaultType}
                inherited={collectionId ? inheritedType : undefined}
              />
              <FieldDescription>
                {collectionId
                  ? `Leave on Use global to inherit ${typeLabel(inheritedType)}. Choose a type to override it for this collection.`
                  : 'Used for new properties unless a collection or property specifies a type. String is the initial default.'}{' '}
                Changing this default preserves the types and values of existing
                properties.
              </FieldDescription>
            </Field>
            <div className="flex justify-end">
              <Button type="submit">
                {busy
                  ? 'Saving…'
                  : collectionId
                    ? 'Save collection'
                    : 'Save default'}
              </Button>
            </div>
          </fieldset>
        </form>
        <MetadataPropertyEditor
          key={definitionRevision}
          data={data}
          collectionId={collectionId}
          busy={busy}
          onSave={save}
          defaultChanged={effectiveDefault !== data.effectiveDefaultType}
          onEdit={() => {
            setPending(null)
            setError('')
            setNotice('')
          }}
        />
        {pending && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-lg border p-4 text-sm"
          >
            <p>{pending.message}</p>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={busy}
                onClick={() =>
                  void save(pending.action, {
                    ...pending.input,
                    confirmImpact: true,
                  })
                }
              >
                Apply definition change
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
          <p role="alert" className="break-words text-sm text-destructive">
            {error}
          </p>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      </CardContent>
    </Card>
  )
}
