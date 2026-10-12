import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { ColorSetManager, type ColorSet } from './color-set-manager'
import { useEffect, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  FieldGroup,
  Field,
  FieldLabel,
  FieldDescription,
} from '@/components/ui/field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  colorDistance,
  colorValues,
  parseColor,
  extractPalette,
} from '@/domain/colors/color'
import { parseSwatchList } from '@/domain/colors/catalog'
import { libraryRequest } from './api'
import { SwatchLibrary, type CatalogSwatch as Swatch } from './swatch-library'
export function ColorPanel({
  imageUrl,
  asPage = false,
  itemIds = [],
  onClose,
}: {
  imageUrl?: string
  asPage?: boolean
  itemIds?: string[]
  onClose: () => void
}) {
  const Content = asPage ? 'div' : DialogContent
  const Header = asPage ? 'header' : DialogHeader
  const Title = asPage ? 'h2' : DialogTitle
  const Description = asPage ? 'p' : DialogDescription
  const [active, setActive] = useState(
    imageUrl || itemIds.length ? 'match' : 'sets',
  )
  const [sets, setSets] = useState<ColorSet[]>([])
  const [setId, setSetId] = useState('')
  const [analyses, setAnalyses] = useState<any[]>([])
  const [swatches, setSwatches] = useState<Swatch[]>([]),
    [list, setList] = useState(''),
    [brand, setBrand] = useState('DND'),
    [filter, setFilter] = useState(''),
    [query, setQuery] = useState(''),
    [name, setName] = useState(''),
    [color, setColor] = useState('#C9829B'),
    [productUrl, setProductUrl] = useState(''),
    [src, setSrc] = useState(imageUrl ?? ''),
    [region, setRegion] = useState({ x: 0, y: 0, w: 100, h: 100 }),
    [palette, setPalette] = useState<{ hex: string; share: number }[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('')
  const image = useRef<HTMLImageElement>(null),
    urlRef = useRef<string | null>(null),
    start = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    void reload()
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    }
  }, [])
  async function reload() {
    try {
      const x = await libraryRequest('?view=colors')
      setSwatches(x.swatches)
      setSets(x.sets)
      const history = await libraryRequest('?view=analyses')
      setAnalyses(history.analyses)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await task()
      await reload()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  function fromImage(
    img: CanvasImageSource,
    width: number,
    height: number,
    selected = region,
  ) {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 512 / Math.max(width, height))
    canvas.width = Math.max(1, Math.round(((width * selected.w) / 100) * scale))
    canvas.height = Math.max(
      1,
      Math.round(((height * selected.h) / 100) * scale),
    )
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.drawImage(
      img,
      (width * selected.x) / 100,
      (height * selected.y) / 100,
      (width * selected.w) / 100,
      (height * selected.h) / 100,
      0,
      0,
      canvas.width,
      canvas.height,
    )
    return extractPalette(
      context.getImageData(0, 0, canvas.width, canvas.height).data,
    )
  }
  const valid = (() => {
    try {
      return parseColor(color)
    } catch {
      return null
    }
  })()
  const values = valid ? colorValues(valid) : null
  const matches = valid
    ? swatches
        .filter(
          (s) =>
            (!filter || s.setIds.includes(filter)) &&
            (!query ||
              `${s.brand} ${s.name}`
                .toLowerCase()
                .includes(query.toLowerCase())),
        )
        .map((s) => ({
          ...s,
          distance: colorDistance(valid, parseColor(s.hex)),
        }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 20)
    : []
  return (
    <ColorShell
      asPage={asPage}
      open
      onOpenChange={(x) => {
        if (!x && !busy) onClose()
      }}
    >
      <Content
        className={
          asPage
            ? 'flex flex-col gap-6'
            : 'sm:max-w-5xl max-h-[90dvh] overflow-y-auto'
        }
      >
        <Header>
          <Title>Color sets & swatches</Title>
          <Description>
            Import product swatches, select an image region and find approximate
            matches. Pixel analysis runs locally. Website imports follow the
            catalog scope and image choices you configure.
          </Description>
        </Header>
        <Tabs value={active} onValueChange={setActive}>
          <TabsList>
            <TabsTrigger value="sets">Color sets</TabsTrigger>
            <TabsTrigger value="library">Swatch library</TabsTrigger>
            <TabsTrigger value="import">Bulk import</TabsTrigger>
            <TabsTrigger value="match">Color matching</TabsTrigger>
          </TabsList>
          <TabsContent value="sets">
            <ColorSetManager
              sets={sets}
              swatches={swatches}
              onChanged={reload}
              onView={() => setActive('library')}
              onChoose={(set) => {
                setSetId(set.id)
                setBrand(set.brand)
                setFilter(set.id)
              }}
            />
          </TabsContent>
          <TabsContent value="library">
            <SwatchLibrary
              swatches={swatches}
              sets={sets}
              reload={reload}
              selectedSet={filter}
            />
          </TabsContent>
          <TabsContent value="import">
            <section aria-label="Swatch import" className="flex flex-col gap-4">
              <h3 className="font-semibold">Product swatches</h3>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="swatch-brand">
                    Brand for image imports
                  </FieldLabel>
                  <Input
                    id="swatch-brand"
                    list="brand-suggestions"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                  />
                  <datalist id="brand-suggestions">
                    {['DND', 'OPI', 'Mooncat'].map((x) => (
                      <option key={x} value={x} />
                    ))}
                  </datalist>
                </Field>
                <Field>
                  <FieldLabel htmlFor="swatch-list">Bulk color list</FieldLabel>
                  <Textarea
                    id="swatch-list"
                    value={list}
                    onChange={(e) => setList(e.target.value)}
                    maxLength={20000}
                    placeholder={
                      'OPI | Product name | #C9829B\nMooncat | Product name | rgb(30, 80, 120)'
                    }
                  />
                  <FieldDescription>
                    1–100 lines: Brand | Product | Color | optional product URL.
                    HEX, RGB, HSV and CMYK percentages. JSON arrays and plain
                    colors also work.
                  </FieldDescription>
                </Field>
                <Button
                  disabled={busy || !list.trim()}
                  onClick={() =>
                    void run(async () => {
                      const result = await libraryRequest('', {
                        action: 'swatches-import',
                        input: {
                          rows: parseSwatchList(list).map((x) => ({
                            ...x,
                            brand: x.brand || brand,
                            colorSetId: setId || undefined,
                          })),
                        },
                      })
                      setMessage(
                        `${result.saved} saved; ${result.duplicates} duplicates.`,
                      )
                    })
                  }
                >
                  Import color list
                </Button>
                <Field>
                  <FieldLabel htmlFor="swatch-files">
                    Bulk swatch images
                  </FieldLabel>
                  <Input
                    id="swatch-files"
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    disabled={busy}
                    onChange={(e) =>
                      void importImages(Array.from(e.target.files ?? []))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="swatch-folder">
                    Choose image folder
                  </FieldLabel>
                  <Input
                    id="swatch-folder"
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    {...({ webkitdirectory: '', directory: '' } as any)}
                    disabled={busy}
                    onChange={(e) =>
                      void importImages(Array.from(e.target.files ?? []))
                    }
                  />
                  <FieldDescription>
                    Up to 500 selected files, 10 MiB each. Images are stored
                    privately and analyzed sequentially; the dominant
                    whole-image color becomes the product swatch. Use the region
                    selector for patterned images.
                  </FieldDescription>
                </Field>
              </FieldGroup>
            </section>
          </TabsContent>
          <TabsContent value="match" className="flex flex-col gap-6">
            {!!itemIds.length && (
              <Button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    let done = 0,
                      skipped = 0
                    for (const itemId of itemIds) {
                      const response = await fetch(`/api/media?item=${itemId}`)
                      const data = await response.json()
                      if (!response.ok)
                        throw new Error('Unable to load selected media.')
                      for (const asset of data.assets) {
                        if (!asset.mimeType.startsWith('image/')) {
                          skipped++
                          continue
                        }
                        setMessage(`Analyzing archived image ${done + 1}`)
                        const file = await fetch(`/api/media?asset=${asset.id}`)
                        if (!file.ok)
                          throw new Error('Unable to load archived image.')
                        const bitmap = await createImageBitmap(
                          await file.blob(),
                          {
                            resizeWidth: 512,
                          },
                        )
                        let colors
                        try {
                          colors = fromImage(
                            bitmap,
                            bitmap.width,
                            bitmap.height,
                            {
                              x: 0,
                              y: 0,
                              w: 100,
                              h: 100,
                            },
                          )
                        } finally {
                          bitmap.close()
                        }
                        await libraryRequest('', {
                          action: 'color-analysis-save',
                          input: {
                            assetId: asset.id,
                            region: { x: 0, y: 0, w: 100, h: 100 },
                            palette: colors,
                          },
                        })
                        done++
                      }
                    }
                    setMessage(
                      `${done} archived images analyzed; ${skipped} videos skipped. Whole-image results may include background/skin; select an individual region for nails.`,
                    )
                  })
                }
              >
                Analyze archived images in {itemIds.length} selected items
              </Button>
            )}
            <section
              aria-label="Color matching"
              className="flex flex-col gap-4"
            >
              <h3 className="font-semibold">Image region and matching</h3>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="match-file">
                    Choose local image
                  </FieldLabel>
                  <Input
                    id="match-file"
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      if (f.size > 10 * 1024 * 1024) {
                        setError('Use an image up to 10 MiB.')
                        return
                      }
                      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
                      urlRef.current = URL.createObjectURL(f)
                      setSrc(urlRef.current)
                      setRegion({ x: 0, y: 0, w: 100, h: 100 })
                      setPalette([])
                    }}
                  />
                </Field>
              </FieldGroup>
              {src && (
                <>
                  <div
                    className="relative"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId)
                      const r = e.currentTarget.getBoundingClientRect()
                      start.current = {
                        x: Math.max(
                          0,
                          Math.min(99, ((e.clientX - r.left) / r.width) * 100),
                        ),
                        y: Math.max(
                          0,
                          Math.min(99, ((e.clientY - r.top) / r.height) * 100),
                        ),
                      }
                    }}
                    onPointerMove={(e) => {
                      if (!start.current) return
                      const r = e.currentTarget.getBoundingClientRect(),
                        x = Math.max(
                          0,
                          Math.min(100, ((e.clientX - r.left) / r.width) * 100),
                        ),
                        y = Math.max(
                          0,
                          Math.min(100, ((e.clientY - r.top) / r.height) * 100),
                        )
                      setRegion({
                        x: Math.min(x, start.current.x),
                        y: Math.min(y, start.current.y),
                        w: Math.max(1, Math.abs(x - start.current.x)),
                        h: Math.max(1, Math.abs(y - start.current.y)),
                      })
                    }}
                    onPointerUp={() => (start.current = null)}
                    onPointerCancel={() => (start.current = null)}
                    style={{ touchAction: 'none' }}
                  >
                    <img
                      ref={image}
                      src={src}
                      alt="Image to select a color region from"
                      className="w-full rounded-lg"
                      draggable={false}
                      onError={() => setError('Image could not be opened.')}
                    />
                    <div
                      className="pointer-events-none absolute border-2 border-primary"
                      style={{
                        left: `${region.x}%`,
                        top: `${region.y}%`,
                        width: `${region.w}%`,
                        height: `${region.h}%`,
                      }}
                    />
                  </div>
                  <p className="text-sm">
                    Drag around the fingernail or use the labelled percentage
                    fields below. This selects a region; it does not
                    automatically identify objects.
                  </p>
                  <FieldGroup className="grid grid-cols-2 gap-3">
                    {(['x', 'y', 'w', 'h'] as const).map((k) => (
                      <Field key={k}>
                        <FieldLabel htmlFor={`region-${k}`}>
                          {{ x: 'Left', y: 'Top', w: 'Width', h: 'Height' }[k]}{' '}
                          %
                        </FieldLabel>
                        <Input
                          id={`region-${k}`}
                          type="number"
                          min={k === 'w' || k === 'h' ? 1 : 0}
                          max={100}
                          value={region[k]}
                          onChange={(e) =>
                            setRegion({
                              ...region,
                              [k]: Number(e.target.value),
                            })
                          }
                        />
                      </Field>
                    ))}
                  </FieldGroup>
                  <Button
                    onClick={() => {
                      setError('')
                      try {
                        if (
                          region.x < 0 ||
                          region.y < 0 ||
                          region.w <= 0 ||
                          region.h <= 0 ||
                          region.x + region.w > 100 ||
                          region.y + region.h > 100
                        )
                          throw new Error(
                            'Keep the selected region within the image.',
                          )
                        const img = image.current!
                        if (!img.complete || !img.naturalWidth)
                          throw new Error('Wait for the image to load.')
                        const result = fromImage(
                          img,
                          img.naturalWidth,
                          img.naturalHeight,
                        )
                        setPalette(result)
                        setColor(result[0].hex)
                      } catch (e) {
                        setError((e as Error).message)
                      }
                    }}
                  >
                    Analyze selected region
                  </Button>
                  {src.startsWith('/api/media?asset=') &&
                    palette.length > 0 && (
                      <Button
                        disabled={busy}
                        variant="outline"
                        onClick={() =>
                          void run(async () => {
                            const assetId = new URL(
                              src,
                              location.origin,
                            ).searchParams.get('asset')
                            await libraryRequest('', {
                              action: 'color-analysis-save',
                              input: { assetId, region, palette },
                            })
                            setMessage(
                              'Color analysis saved with product matches.',
                            )
                          })
                        }
                      >
                        Save region analysis
                      </Button>
                    )}
                  <div className="flex flex-wrap gap-2">
                    {palette.map((x) => (
                      <Button
                        key={x.hex}
                        variant="outline"
                        onClick={() => setColor(x.hex)}
                      >
                        <span
                          className="size-5 rounded border"
                          style={{ backgroundColor: x.hex }}
                        />
                        {x.hex} · {Math.round(x.share * 100)}%
                      </Button>
                    ))}
                  </div>
                </>
              )}
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="match-color">Color to match</FieldLabel>
                  <Input
                    id="match-color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                  />
                  {values && (
                    <FieldDescription>
                      {values.hex} · {values.rgb}
                      <br />
                      {values.hsv}
                      <br />
                      {values.cmyk} (approximate, unprofiled)
                    </FieldDescription>
                  )}
                </Field>
                <Field>
                  <FieldLabel htmlFor="match-brand">Match color set</FieldLabel>
                  <NativeSelect
                    id="match-brand"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <NativeSelectOption value="">
                      All color sets
                    </NativeSelectOption>
                    {sets.map((set) => (
                      <NativeSelectOption key={set.id} value={set.id}>
                        {set.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
                <Field>
                  <FieldLabel htmlFor="match-search">Product search</FieldLabel>
                  <Input
                    id="match-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="swatch-name">
                    Name for this color
                  </FieldLabel>
                  <Input
                    id="swatch-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={200}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="swatch-url">
                    Product/source URL (optional)
                  </FieldLabel>
                  <Input
                    id="swatch-url"
                    type="url"
                    value={productUrl}
                    onChange={(e) => setProductUrl(e.target.value)}
                  />
                </Field>
                <Button
                  disabled={busy || !valid || !name.trim()}
                  onClick={() =>
                    void run(async () => {
                      await libraryRequest('', {
                        action: 'swatches-import',
                        input: {
                          rows: [
                            {
                              colorSetId: setId || undefined,
                              brand,
                              name,
                              color,
                              productUrl: productUrl || null,
                              source: 'user-selected',
                            },
                          ],
                        },
                      })
                      setMessage('Swatch saved.')
                    })
                  }
                >
                  Save this swatch
                </Button>
              </FieldGroup>
            </section>
            <section aria-label="Product color matches">
              <h3 className="font-semibold">
                Nearest catalog colors · {swatches.length} imported swatches
              </h3>
              <p className="text-sm text-muted-foreground">
                Matches use CIELAB ΔE76. Photos, lighting, finishes and screen
                calibration affect results; this is not proof of an exact polish
                match.
              </p>
              <ol className="grid gap-3 sm:grid-cols-2">
                {matches.map((x) => (
                  <li
                    key={x.id}
                    className="flex items-center gap-3 rounded-lg border p-3"
                  >
                    <span
                      className="size-10 shrink-0 rounded border"
                      style={{ backgroundColor: x.hex }}
                      aria-label={x.hex}
                    />
                    <span>
                      {x.brand} {x.name}
                      <br />
                      <span className="text-sm text-muted-foreground">
                        {x.hex} · ΔE {x.distance.toFixed(2)}
                      </span>
                      {x.productUrl && (
                        <>
                          ·{' '}
                          <a
                            href={x.productUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline"
                          >
                            Product
                          </a>
                        </>
                      )}
                      {x.imageItemId && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={async () => {
                            try {
                              const response = await fetch(
                                `/api/media?item=${x.imageItemId}`,
                              )
                              const data = await response.json()
                              if (!response.ok || !data.assets[0])
                                throw new Error('No imported image available.')
                              setSrc(`/api/media?asset=${data.assets[0].id}`)
                              setRegion({ x: 0, y: 0, w: 100, h: 100 })
                            } catch (e) {
                              setError((e as Error).message)
                            }
                          }}
                        >
                          View image
                        </Button>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
              {!swatches.length && (
                <p>
                  No catalog yet. Import your brand color lists or swatch
                  images.
                </p>
              )}
            </section>
            <details>
              <summary>Recent saved analyses ({analyses.length})</summary>
              <ol className="flex max-h-64 flex-col gap-3 overflow-y-auto">
                {analyses.map((x) => (
                  <li key={x.id}>
                    <span>
                      {new Date(x.createdAt).toLocaleString()} · {x.method}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {x.palette.map((p: any) => (
                        <Button
                          key={p.hex}
                          variant="outline"
                          size="sm"
                          onClick={() => setColor(p.hex)}
                        >
                          <span
                            className="size-4 rounded border"
                            style={{ backgroundColor: p.hex }}
                          />
                          {p.hex}
                        </Button>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setSrc(`/api/media?asset=${x.assetId}`)
                        setRegion(x.region)
                        setPalette(x.palette)
                      }}
                    >
                      Open analyzed image
                    </Button>
                  </li>
                ))}
              </ol>
            </details>
          </TabsContent>
        </Tabs>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        {!asPage && (
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={onClose}>
              Close color studio
            </Button>
          </DialogFooter>
        )}
      </Content>
    </ColorShell>
  )
  function importImages(files: File[]) {
    void run(async () => {
      const images = files.filter((f) =>
        /^image\/(jpeg|png|gif|webp)$/.test(f.type),
      )
      if (!images.length || images.length > 500)
        throw new Error('Choose 1–500 supported images.')
      if (images.some((f) => f.size > 10 * 1024 * 1024))
        throw new Error('Each swatch image must be at most 10 MiB.')
      const failures: string[] = []
      let saved = 0,
        failed = 0
      for (const file of images) {
        setMessage(
          `Importing ${saved + failed + 1} of ${images.length}: ${file.name}`,
        )
        try {
          const bytes = await file.arrayBuffer()
          const hash = Array.from(
            new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
          )
            .map((x) => x.toString(16).padStart(2, '0'))
            .join('')
          const bitmap = await createImageBitmap(file, { resizeWidth: 512 })
          let colors
          try {
            colors = fromImage(bitmap, bitmap.width, bitmap.height, {
              x: 0,
              y: 0,
              w: 100,
              h: 100,
            })
          } finally {
            bitmap.close()
          }
          const item = await libraryRequest('', {
            action: 'swatch-image',
            input: { hash, name: file.name },
          })
          const data = new FormData()
          data.append('files', file)
          data.append('expectedCount', '1')
          const uploaded = await fetch(`/api/media?item=${item.id}`, {
            method: 'POST',
            body: data,
          })
          const result = await uploaded.json()
          if (!uploaded.ok || result.failed)
            throw new Error('Image storage failed.')
          await libraryRequest('', {
            action: 'swatches-import',
            input: {
              rows: [
                {
                  colorSetId: setId || undefined,
                  brand,
                  name: file.name.replace(/\.[^.]+$/, ''),
                  color: colors[0].hex,
                  imageItemId: item.id,
                  source: 'image-dominant-color',
                },
              ],
            },
          })
          saved++
        } catch (error) {
          failed++
          failures.push(`${file.name}: ${(error as Error).message}`)
        }
      }
      setMessage(
        `${saved} image swatches imported; ${failed} failed. Failed imports can be retried; existing files/colors deduplicate.${failures.length ? ` Failed files: ${failures.join('; ')}` : ''}`,
      )
    })
  }
}

function ColorShell({
  asPage,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Dialog>, 'children'> & {
  asPage: boolean
  children: React.ReactNode
}) {
  return asPage ? <div>{children}</div> : <Dialog {...props}>{children}</Dialog>
}
