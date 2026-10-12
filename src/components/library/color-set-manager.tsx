import { Heart, Pin, MoreHorizontal } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { CatalogImportControls } from './catalog-import-controls'
import { useState } from 'react'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card'
import {
  FieldGroup,
  Field,
  FieldLabel,
  FieldDescription,
} from '@/components/ui/field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Checkbox } from '@/components/ui/checkbox'
import { extractPalette } from '@/domain/colors/color'
import type { SiteSwatch } from '@/services/colors/site-catalog.server'
import { libraryRequest } from './api'
export type ColorSet = {
  id: string
  name: string
  brand: string
  favorite: boolean
  pinned: boolean
  sourceUrl: string | null
}
type Preview = {
  swatches: SiteSwatch[]
  groups: { name: string; url: string }[]
  filters: { name: string; value: string }[]
  nextUrl: string | null
  notice: string
  url: string
}
export function ColorSetManager({
  sets,
  swatches,
  onChoose,
  onChanged,
  onView,
}: {
  sets: ColorSet[]
  swatches: { setIds: string[] }[]
  onChoose: (set: ColorSet) => void
  onView: () => void
  onChanged: () => Promise<void>
}) {
  const [completed, setCompleted] = useState<string[]>([])
  const [name, setName] = useState('DND'),
    [brand, setBrand] = useState('DND'),
    [url, setUrl] = useState('https://www.dndgel.com/collections/dnd-duo'),
    [id, setId] = useState(''),
    [preview, setPreview] = useState<Preview | null>(null),
    [chosen, setChosen] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [images, setImages] = useState<Record<string, string>>({})
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
      await onChanged()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  function choose(set: ColorSet) {
    setId(set.id)
    setName(set.name)
    setBrand(set.brand)
    setUrl(set.sourceUrl ?? '')
    setPreview(null)
    setChosen([])
    onChoose(set)
  }
  async function saveSet() {
    const x = await libraryRequest('', {
      action: id ? 'color-set-update' : 'color-set-save',
      ...(id
        ? { input: { id, patch: { name, brand, sourceUrl: url || null } } }
        : { input: { name, brand, sourceUrl: url || null } }),
    })
    const saved = x.set ?? {
      id,
      name,
      brand,
      sourceUrl: url || null,
      favorite: false,
      pinned: false,
    }
    setId(saved.id)
    onChoose(saved)
    return saved.id as string
  }
  async function importSelected() {
    if (!preview || !chosen.length || chosen.length > 25)
      throw new Error('Choose 1–25 swatches per import.')
    const currentSet = id || (await saveSet())
    let saved = 0
    const failures: string[] = []
    for (const swatch of preview.swatches.filter((x) =>
      chosen.includes(x.productUrl),
    )) {
      setMessage(`Importing ${swatch.name}…`)
      try {
        let color = swatch.color,
          imageItemId: string | undefined
        if (swatch.imageUrl) {
          const archived = await libraryRequest('', {
            action: 'site-swatch-image',
            input: { url: swatch.imageUrl, name: swatch.name },
          })
          imageItemId = archived.itemId
          const path = `/api/media?asset=${archived.assetId}`,
            response = await fetch(path)
          if (!response.ok) throw new Error('Unable to read archived swatch.')
          const bitmap = await createImageBitmap(await response.blob())
          try {
            const canvas = document.createElement('canvas')
            canvas.width = 128
            canvas.height = 128
            const ctx = canvas.getContext('2d', { willReadFrequently: true })!
            ctx.drawImage(
              bitmap,
              bitmap.width / 4,
              bitmap.height / 4,
              bitmap.width / 2,
              bitmap.height / 2,
              0,
              0,
              128,
              128,
            )
            color =
              color ??
              extractPalette(ctx.getImageData(0, 0, 128, 128).data)[0].hex
          } finally {
            bitmap.close()
          }
          setImages((old) => ({ ...old, [swatch.productUrl]: path }))
        }
        if (!color) throw new Error('No usable color or image found.')
        await libraryRequest('', {
          action: 'swatches-import',
          input: {
            rows: [
              {
                name: swatch.name,
                brand,
                color,
                colorSetId: currentSet,
                productUrl: swatch.productUrl,
                imageUrl: swatch.imageUrl,
                imageItemId,
                source: 'website-first-image-center-region',
              },
            ],
          },
        })
        saved++
        setCompleted((old) => [...new Set([...old, swatch.productUrl])])
      } catch (e) {
        failures.push(`${swatch.name}: ${(e as Error).message}`)
      }
    }
    setChosen([])
    setMessage(
      `${saved} swatches imported. ${failures.length ? `Failed: ${failures.join('; ')}` : 'Original first images archived privately; approximate color sampled from the central region.'}`,
    )
  }
  return (
    <section aria-label="Color sets" className="flex flex-col gap-4">
      <FieldGroup className="grid gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="set-name">Color set name</FieldLabel>
          <Input
            id="set-name"
            value={name}
            maxLength={100}
            onChange={(e) => {
              setName(e.target.value)
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="set-brand">Brand</FieldLabel>
          <Input
            id="set-brand"
            value={brand}
            maxLength={100}
            onChange={(e) => {
              setBrand(e.target.value)
            }}
          />
        </Field>
      </FieldGroup>
      <Button
        variant="outline"
        className="self-start"
        disabled={busy || !name.trim()}
        onClick={() =>
          void run(async () => {
            await saveSet()
            setMessage('Color set saved and selected for imports.')
          })
        }
      >
        Save color set
      </Button>
      <CatalogImportControls
        name={name}
        brand={brand}
        url={url}
        onUrlChange={(value) => {
          setUrl(value)
          setPreview(null)
        }}
        onChanged={onChanged}
      />
      <details className="rounded-lg border p-4">
        <summary className="cursor-pointer font-medium">
          Manual page preview & selection
        </summary>
        <div className="mt-4 flex flex-col gap-4">
          <Button
            variant="ghost"
            className="self-start"
            onClick={() => {
              setId('')
              setName('')
              setBrand('')
              setUrl('')
            }}
          >
            New color set
          </Button>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="catalog-url">Collection page URL</FieldLabel>
              <Input
                id="catalog-url"
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value)
                  setPreview(null)
                  setChosen([])
                }}
              />
              <FieldDescription>
                Preview one public page. First product images become swatch
                candidates. Only selected images are fetched; product pages and
                further pages are not followed automatically.
              </FieldDescription>
            </Field>
          </FieldGroup>
          <Button
            variant="outline"
            className="self-start"
            disabled={busy || !url}
            onClick={() =>
              void run(async () => {
                const x = await libraryRequest('', {
                  action: 'site-catalog-preview',
                  input: { url },
                })
                setPreview(x)
                setChosen([])
                setMessage(
                  `${x.swatches.length} candidates found. Select the swatches to import.`,
                )
              })
            }
          >
            Preview website page
          </Button>
          {preview && (
            <>
              <p className="text-sm text-muted-foreground">{preview.notice}</p>
              {!!preview.groups.length && (
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="source-collection">
                      Source collections
                    </FieldLabel>
                    <NativeSelect
                      id="source-collection"
                      value=""
                      onChange={(e) => {
                        const group = preview.groups.find(
                          (x) => x.url === e.target.value,
                        )
                        if (group) {
                          setUrl(group.url)
                          setName(group.name)
                          setPreview(null)
                          setChosen([])
                        }
                      }}
                    >
                      <NativeSelectOption value="">
                        Choose a source collection…
                      </NativeSelectOption>
                      {preview.groups.map((x) => (
                        <NativeSelectOption key={x.url} value={x.url}>
                          {x.name}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                    <FieldDescription>
                      Choose a source collection, then preview it to confirm
                      membership before import.
                    </FieldDescription>
                  </Field>
                </FieldGroup>
              )}
              {!!preview.filters.length && (
                <p className="text-sm text-muted-foreground">
                  Product-type filters:{' '}
                  {preview.filters.map((x) => x.value).join(' · ')}. Product
                  types do not define color collection membership.
                </p>
              )}
              <div className="flex flex-nowrap items-center gap-2 overflow-x-auto">
                <Button
                  variant="outline"
                  className="shrink-0"
                  disabled={busy}
                  onClick={() =>
                    setChosen(
                      preview.swatches
                        .filter(
                          (x) =>
                            (x.imageUrl || x.color) &&
                            !completed.includes(x.productUrl),
                        )
                        .slice(0, 25)
                        .map((x) => x.productUrl),
                    )
                  }
                >
                  Select up to 25
                </Button>
                <span className="shrink-0 text-sm text-muted-foreground">
                  {chosen.length} selected
                </span>
                <Button
                  className="shrink-0"
                  disabled={busy || !chosen.length}
                  onClick={() => void run(importSelected)}
                >
                  Import selected swatches & images
                </Button>
              </div>
              <ul className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
                {preview.swatches.map((x) => (
                  <li
                    key={x.productUrl}
                    className="flex min-w-0 items-start gap-2 rounded-md border p-3"
                  >
                    <Checkbox
                      aria-label={`Import ${x.name}`}
                      disabled={
                        busy ||
                        (!x.imageUrl && !x.color) ||
                        (chosen.length >= 25 && !chosen.includes(x.productUrl))
                      }
                      checked={chosen.includes(x.productUrl)}
                      onCheckedChange={(checked) =>
                        setChosen((old) =>
                          checked
                            ? [...old, x.productUrl]
                            : old.filter((y) => y !== x.productUrl),
                        )
                      }
                    />
                    <div className="min-w-0">
                      <p className="truncate" title={x.name}>
                        {x.name}
                      </p>
                      {completed.includes(x.productUrl) && (
                        <p className="text-xs text-muted-foreground">
                          Imported
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {x.color || 'Color from first product image'}
                      </p>
                      <a
                        href={x.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs underline"
                      >
                        Product page
                      </a>
                      {images[x.productUrl] && (
                        <img
                          className="mt-2 size-16 rounded-md object-cover"
                          src={images[x.productUrl]}
                          alt={`Imported swatch of ${x.name}`}
                        />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {preview.nextUrl && (
                <Button
                  variant="outline"
                  className="self-start"
                  disabled={busy}
                  onClick={() => {
                    setUrl(preview.nextUrl!)
                    setPreview(null)
                    setChosen([])
                  }}
                >
                  Prepare next page
                </Button>
              )}
            </>
          )}
        </div>
      </details>
      <h3 className="font-medium">Your color sets</h3>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sets.map((set) => (
          <Card key={set.id} size="sm">
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                <span className="truncate">{set.name}</span>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Color set actions for ${set.name}`}
                      />
                    }
                  >
                    <MoreHorizontal />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onClick={() => {
                        choose(set)
                      }}
                    >
                      Edit name, brand & website
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={async () => {
                        try {
                          await libraryRequest('', {
                            action: 'color-set-update',
                            input: {
                              id: set.id,
                              patch: { favorite: !set.favorite },
                            },
                          })
                          onChanged()
                        } catch (e) {
                          setMessage((e as Error).message)
                        }
                      }}
                    >
                      <Heart />
                      {set.favorite ? 'Unfavorite' : 'Favorite'}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={async () => {
                        try {
                          await libraryRequest('', {
                            action: 'color-set-update',
                            input: {
                              id: set.id,
                              patch: { pinned: !set.pinned },
                            },
                          })
                          onChanged()
                        } catch (e) {
                          setMessage((e as Error).message)
                        }
                      }}
                    >
                      <Pin />
                      {set.pinned ? 'Unpin' : 'Pin'}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={async () => {
                        try {
                          await libraryRequest('', {
                            action: 'color-set-delete',
                            input: { id: set.id },
                          })
                          onChanged()
                        } catch (e) {
                          setMessage((e as Error).message)
                        }
                      }}
                    >
                      Remove set (keep swatches)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardTitle>
              <CardDescription>
                {set.brand} ·{' '}
                {swatches.filter((x) => x.setIds.includes(set.id)).length}{' '}
                {swatches.filter((x) => x.setIds.includes(set.id)).length === 1
                  ? 'swatch'
                  : 'swatches'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  choose(set)
                  onView()
                }}
              >
                Open set
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
