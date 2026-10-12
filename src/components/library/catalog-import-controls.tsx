import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import {
  FieldGroup,
  Field,
  FieldLabel,
  FieldDescription,
} from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { imageNumbers } from '@/domain/colors/catalog-import'
import { libraryRequest } from './api'
type Job = {
  id: string
  rootUrl: string
  name: string
  status: string
  error: string | null
  issues?: { name: string; error: string }[]
  progress: {
    pages: number
    products: number
    pending: number
    skipped: number
  }
}
export function CatalogImportControls({
  name,
  brand,
  url,
  onUrlChange,
  onChanged,
}: {
  name: string
  brand: string
  url: string
  onUrlChange: (url: string) => void
  onChanged: () => Promise<void>
}) {
  const [jobs, setJobs] = useState<Job[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [pacingEnabled, setPacingEnabled] = useState(true),
    [scope, setScope] = useState('all'),
    [source, setSource] = useState('listing'),
    [numbers, setNumbers] = useState('1'),
    [productUrl, setProductUrl] = useState(''),
    [gallery, setGallery] = useState<{
      url: string
      images: { url: string; alt: string }[]
    } | null>(null),
    [selected, setSelected] = useState<number[]>([1]),
    [overrides, setOverrides] = useState<
      { productUrl: string; imageIndices: number[] }[]
    >([]),
    [notice, setNotice] = useState('')
  async function refresh() {
    const x = await libraryRequest('?view=catalog-imports')
    setJobs(x.imports)
  }
  const active = jobs.some((job) => ['queued', 'running'].includes(job.status))
  useEffect(() => {
    void refresh().catch(() => {})
    const interval = setInterval(
      () => {
        void refresh()
          .then(() => {
            if (active) return onChanged()
          })
          .catch(() => {})
      },
      active ? 5000 : 10000,
    )
    return () => clearInterval(interval)
  }, [active])
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
      await refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section
      aria-label="Automatic catalog import"
      className="flex flex-col gap-4 rounded-lg border p-4"
    >
      <div>
        <h3 className="font-medium">Import brand collections</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Default: all discovered color collections and every page, using each
          product’s first listing image. The background worker imports and
          analyzes swatches automatically.
        </p>
      </div>
      <Field>
        <FieldLabel>
          <Checkbox
            checked={pacingEnabled}
            onCheckedChange={(checked) => setPacingEnabled(!!checked)}
            disabled={busy}
          />
          Use download pacing
        </FieldLabel>
        <FieldDescription>
          On by default. Uncheck to skip deliberate pauses for this import;
          requests remain sequential.
        </FieldDescription>
      </Field>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="catalog-source">Catalog source URL</FieldLabel>
          <Input
            id="catalog-source"
            type="url"
            value={url}
            onChange={(e) => onUrlChange(e.target.value)}
          />
        </Field>
      </FieldGroup>
      <Button
        className="self-start"
        disabled={
          busy ||
          !name.trim() ||
          !brand.trim() ||
          !url ||
          jobs.some(
            (job) =>
              job.rootUrl === url &&
              ['queued', 'running', 'paused'].includes(job.status),
          )
        }
        onClick={() =>
          void run(async () => {
            await libraryRequest('', {
              action: 'catalog-import-start',
              input: {
                name,
                brand,
                url,
                options: {
                  pacingEnabled,
                  allCollections: scope === 'all',
                  imageSource: source,
                  imageIndices: imageNumbers(numbers),
                  overrides,
                },
              },
            })
            setPacingEnabled(true)
            setNotice(
              'Import queued. You can leave this page; the catalog worker processes it in the background.',
            )
          })
        }
      >
        {scope === 'all' ? 'Import all collections' : 'Import this collection'}
      </Button>
      <details>
        <summary className="cursor-pointer text-sm font-medium">
          Customize collections and images
        </summary>
        <div className="mt-4 flex flex-col gap-4">
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="catalog-scope">Collections</FieldLabel>
              <NativeSelect
                id="catalog-scope"
                value={scope}
                onChange={(e) => setScope(e.target.value)}
              >
                <NativeSelectOption value="all">
                  All discovered color collections
                </NativeSelectOption>
                <NativeSelectOption value="one">
                  Only this collection
                </NativeSelectOption>
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="catalog-images">Image source</FieldLabel>
              <NativeSelect
                id="catalog-images"
                value={source}
                onChange={(e) => setSource(e.target.value)}
              >
                <NativeSelectOption value="listing">
                  Collection listing images
                </NativeSelectOption>
                <NativeSelectOption value="detail">
                  Product detail gallery
                </NativeSelectOption>
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="catalog-indices">Image positions</FieldLabel>
              <Input
                id="catalog-indices"
                value={numbers}
                onChange={(e) => setNumbers(e.target.value)}
                placeholder="1 or 1, 2, 3"
              />
              <FieldDescription>
                One-based positions. The first chosen image defines the swatch
                color; all chosen images are archived. Missing positions are
                reported, not replaced silently.
              </FieldDescription>
            </Field>
          </FieldGroup>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="catalog-product">
                Customize one product’s gallery
              </FieldLabel>
              <Input
                id="catalog-product"
                type="url"
                value={productUrl}
                onChange={(e) => {
                  setProductUrl(e.target.value)
                  setGallery(null)
                }}
                placeholder="https://www.dndgel.com/products/…"
              />
              <FieldDescription>
                Load a detail page to choose alternate images for this product.
                Gallery thumbnails are fetched through the app from public image
                hosts when opened.
              </FieldDescription>
            </Field>
          </FieldGroup>
          <Button
            variant="outline"
            className="self-start"
            disabled={busy || !productUrl}
            onClick={() =>
              void run(async () => {
                const x = await libraryRequest('', {
                  action: 'site-product-gallery',
                  input: { url: productUrl },
                })
                setGallery(x)
                setSelected([1])
              })
            }
          >
            Load product gallery
          </Button>
          {gallery && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {gallery.images.map((image, index) => (
                  <label
                    key={image.url}
                    className="flex flex-col gap-2 rounded-lg border p-2"
                  >
                    <img
                      src={`/api/library?view=catalog-image&url=${encodeURIComponent(image.url)}`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      alt={image.alt || `Product image ${index + 1}`}
                      className="aspect-square w-full rounded-md object-contain"
                    />
                    <span className="flex items-center gap-2 text-sm">
                      <Checkbox
                        aria-label={`Use product image ${index + 1}`}
                        checked={selected.includes(index + 1)}
                        onCheckedChange={(checked) =>
                          setSelected((old) =>
                            checked
                              ? [...old, index + 1]
                              : old.filter((x) => x !== index + 1),
                          )
                        }
                      />
                      Image {index + 1}
                    </span>
                  </label>
                ))}
              </div>
              {!gallery.images.length && (
                <p>No supported product gallery was found.</p>
              )}
              <Button
                variant="outline"
                className="self-start"
                disabled={!selected.length}
                onClick={() => {
                  setOverrides((old) => [
                    ...old.filter((x) => x.productUrl !== gallery.url),
                    { productUrl: gallery.url, imageIndices: selected },
                  ])
                  setNotice(
                    'Custom images saved for the next import. Other products keep the default image selection.',
                  )
                }}
              >
                Use selected images for this product
              </Button>
            </>
          )}
          {!!overrides.length && (
            <p className="text-sm text-muted-foreground">
              {overrides.length} product-specific image choices configured.
            </p>
          )}
        </div>
      </details>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-col gap-3" aria-label="Catalog import queue">
        {jobs.map((job) => (
          <div
            key={job.id}
            className="flex flex-col gap-2 rounded-md border p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{job.name}</span>
              <span className="text-sm text-muted-foreground">
                {job.status}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">
              {job.progress.pages} pages · {job.progress.products} product
              memberships · {job.progress.pending}{' '}
              {job.status === 'cancelled' ? 'not processed' : 'remaining'} ·{' '}
              {job.progress.skipped} skipped
            </p>
            {job.error && (
              <p role="alert" className="text-sm">
                {job.error}
              </p>
            )}
            {!!job.issues?.length && (
              <details>
                <summary className="cursor-pointer text-sm">
                  Skipped or failed pages/products
                </summary>
                <ul className="mt-2 flex flex-col gap-1 text-sm">
                  {job.issues.map((issue, index) => (
                    <li key={index}>
                      {issue.name}: {issue.error}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {!['complete', 'cancelled'].includes(job.status) && (
              <div className="flex flex-nowrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await libraryRequest('', {
                        action: 'catalog-import-control',
                        input: {
                          id: job.id,
                          kind: job.status === 'paused' ? 'resume' : 'pause',
                        },
                      })
                      setNotice(
                        job.status === 'paused'
                          ? 'Import queued to resume.'
                          : 'Import paused.',
                      )
                    })
                  }
                >
                  {job.status === 'paused' ? 'Resume after review' : 'Pause'}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await libraryRequest('', {
                        action: 'catalog-import-control',
                        input: { id: job.id, kind: 'cancel' },
                      })
                      setNotice('Import cancelled.')
                    })
                  }
                >
                  Cancel import
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        One operation at a time, with at least two seconds before source
        requests. Access restrictions pause the import. Pause/cancel may allow
        the current operation to finish. The catalog worker must be running;
        this queue is separate from Instagram capture.
      </p>
    </section>
  )
}
