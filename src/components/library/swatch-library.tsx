import { useEffect, useState } from 'react'
import { Heart, Pin, MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { colorValues, parseColor } from '@/domain/colors/color'
import { libraryRequest } from './api'
export type CatalogSwatch = {
  id: string
  name: string
  brand: string
  hex: string
  productUrl: string | null
  previewAssetId?: string | null
  imageItemId: string | null
  setIds: string[]
  favorite: boolean
  pinned: boolean
  workflow: string
  notes: string
  hashtags: string[]
  altText: string | null
}
export function SwatchLibrary({
  swatches,
  sets,
  reload,
  selectedSet,
}: {
  swatches: CatalogSwatch[]
  sets: { id: string; name: string }[]
  selectedSet?: string
  reload: () => Promise<void>
}) {
  const [query, setQuery] = useState(''),
    [setId, setSetId] = useState(''),
    [filter, setFilter] = useState('all'),
    [selected, setSelected] = useState<string[]>([]),
    [editing, setEditing] = useState<CatalogSwatch | null>(null),
    [error, setError] = useState(''),
    [trash, setTrash] = useState<CatalogSwatch[]>([]),
    [page, setPage] = useState(0)
  useEffect(() => {
    setSetId(selectedSet ?? '')
    setPage(0)
  }, [selectedSet])
  const [bulkOpen, setBulkOpen] = useState(false),
    [bulkPatch, setBulkPatch] = useState<Record<string, unknown>>({})
  const rows = (filter === 'trash' ? trash : swatches)
    .filter(
      (x) =>
        (!setId || x.setIds?.includes(setId)) &&
        (filter !== 'favorites' || x.favorite) &&
        (!['new', 'used', 'done'].includes(filter) || x.workflow === filter) &&
        `${x.brand} ${x.name} ${x.hex} ${x.hashtags?.join(' ')}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name),
    )
  async function patch(
    ids: string[],
    patch: Record<string, unknown>,
    move?: string,
  ) {
    try {
      await libraryRequest('', {
        action: 'swatches-edit',
        input: { ids, patch, ...(move ? { setId: move } : {}) },
      })
      await reload()
      if (filter === 'trash')
        setTrash(
          (await libraryRequest('', { action: 'swatches-trash-list' }))
            .swatches,
        )
      setSelected([])
      setError('')
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }
  return (
    <section className="flex flex-col gap-4" aria-label="Swatch library">
      <h3 className="font-semibold">Swatch library</h3>
      <p className="text-sm text-muted-foreground">
        Separate reference collections for color matching. Website imports
        retain the original product link.
      </p>
      <Input
        aria-label="Search swatches"
        placeholder="Search brand, color name, hex or hashtags"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setPage(0)
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label="Swatch collection"
          value={setId}
          onChange={(e) => {
            setSetId(e.target.value)
            setPage(0)
            setSelected([])
          }}
        >
          <NativeSelectOption value="">All color sets</NativeSelectOption>
          {sets.map((x) => (
            <NativeSelectOption key={x.id} value={x.id}>
              {x.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label="Swatch filter"
          value={filter}
          onChange={async (e) => {
            setFilter(e.target.value)
            setPage(0)
            setSelected([])
            if (e.target.value === 'trash')
              setTrash(
                (await libraryRequest('', { action: 'swatches-trash-list' }))
                  .swatches,
              )
          }}
        >
          {['all', 'favorites', 'new', 'used', 'done', 'trash'].map((x) => (
            <NativeSelectOption key={x} value={x}>
              {x}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button
          variant="outline"
          size="sm"
          disabled={rows.length > 500}
          onClick={() =>
            setSelected(selected.length ? [] : rows.map((x) => x.id))
          }
        >
          {selected.length ? 'Clear selection' : 'Select all'}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="outline" size="sm" disabled={!selected.length} />
            }
          >
            Selection ({selected.length})
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              onClick={() => {
                setBulkPatch({})
                setBulkOpen(true)
              }}
            >
              Edit selected metadata
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => void patch(selected, { pinned: true })}
            >
              Pin
            </DropdownMenuItem>
            {['new', 'used', 'done'].map((workflow) => (
              <DropdownMenuItem
                key={workflow}
                onClick={() => void patch(selected, { workflow })}
              >
                {workflow.toUpperCase()}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem
              onClick={() => void patch(selected, { favorite: true })}
            >
              Favorite
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                void patch(selected, { trashed: filter !== 'trash' })
              }
            >
              {filter === 'trash' ? 'Restore' : 'Move to Trash'}
            </DropdownMenuItem>
            {sets.map((x) => (
              <DropdownMenuItem
                key={x.id}
                onClick={() => void patch(selected, {}, x.id)}
              >
                Move to {x.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.slice(page * 24, page * 24 + 24).map((x) => (
          <article
            data-object-id={x.id}
            key={x.id}
            className="min-w-0 rounded-xl border bg-card p-3"
          >
            <div className="flex items-center gap-3">
              <Checkbox
                checked={selected.includes(x.id)}
                aria-label={`Select swatch ${x.name}`}
                onCheckedChange={() =>
                  setSelected((old) =>
                    old.includes(x.id)
                      ? old.filter((id) => id !== x.id)
                      : [...old, x.id],
                  )
                }
              />
              {x.previewAssetId ? (
                <img
                  src={`/api/media?asset=${x.previewAssetId}`}
                  alt={x.altText || `${x.brand} ${x.name} swatch`}
                  loading="lazy"
                  className="size-12 shrink-0 rounded-lg border object-contain"
                />
              ) : (
                <span
                  className="size-12 shrink-0 rounded-lg border"
                  style={{ backgroundColor: x.hex }}
                  aria-label={x.hex}
                />
              )}

              <div className="min-w-0">
                <p className="truncate font-medium">{x.name}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {x.brand} · {x.hex}
                </p>
              </div>
            </div>
            <p className="mt-2 truncate text-xs text-muted-foreground">
              {x.hashtags?.map((t) => `#${t}`).join(' ') ||
                sets
                  .filter((s) => x.setIds?.includes(s.id))
                  .map((s) => s.name)
                  .join(', ')}
            </p>
            <div className="mt-2 flex flex-nowrap items-center gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Pin swatch ${x.name}`}
                aria-pressed={x.pinned}
                onClick={() => void patch([x.id], { pinned: !x.pinned })}
              >
                <Pin className={x.pinned ? 'fill-current' : ''} />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Favorite swatch ${x.name}`}
                aria-pressed={x.favorite}
                onClick={() => void patch([x.id], { favorite: !x.favorite })}
              >
                <Heart className={x.favorite ? 'fill-current' : ''} />
              </Button>
              <span className="ml-auto text-xs text-muted-foreground">
                {x.workflow.toUpperCase()}
              </span>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Swatch actions for ${x.name}`}
                    />
                  }
                >
                  <MoreHorizontal />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setEditing(x)}>
                    Details / edit metadata
                  </DropdownMenuItem>
                  {x.productUrl && (
                    <DropdownMenuItem
                      render={
                        <a
                          href={x.productUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        />
                      }
                    >
                      Open product website
                    </DropdownMenuItem>
                  )}
                  {['new', 'used', 'done'].map((workflow) => (
                    <DropdownMenuItem
                      key={workflow}
                      onClick={() => void patch([x.id], { workflow })}
                    >
                      {workflow.toUpperCase()}
                    </DropdownMenuItem>
                  ))}
                  {sets.map((s) => (
                    <DropdownMenuItem
                      key={s.id}
                      onClick={() => void patch([x.id], {}, s.id)}
                    >
                      Move to {s.name}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuItem
                    onClick={() =>
                      void patch([x.id], { trashed: filter !== 'trash' })
                    }
                  >
                    {filter === 'trash' ? 'Restore' : 'Move to Trash'}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </article>
        ))}
      </div>
      <div className="flex items-center justify-center gap-3">
        <Button
          variant="ghost"
          disabled={page === 0}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <span className="text-sm">
          {Math.min(page + 1, Math.max(1, Math.ceil(rows.length / 24)))} /{' '}
          {Math.max(1, Math.ceil(rows.length / 24))} · {rows.length} swatches
        </span>
        <Button
          variant="ghost"
          disabled={(page + 1) * 24 >= rows.length}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {selected.length} swatches</DialogTitle>
            <DialogDescription>
              Only enabled fields change. Hashtags replace the selected
              swatches’ current tags.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-3"
            onSubmit={async (e) => {
              e.preventDefault()
              if (await patch(selected, bulkPatch)) setBulkOpen(false)
            }}
          >
            {['brand', 'notes', 'hashtags', 'altText'].map((key) => (
              <div key={key}>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={key in bulkPatch}
                    onCheckedChange={(enabled) =>
                      setBulkPatch((old) => {
                        const next = { ...old }
                        if (enabled) next[key] = key === 'hashtags' ? [] : ''
                        else delete next[key]
                        return next
                      })
                    }
                  />
                  Change {key}
                </label>
                <Input
                  aria-label={`Bulk swatch ${key}`}
                  disabled={!(key in bulkPatch)}
                  value={
                    key === 'hashtags'
                      ? ((bulkPatch[key] as string[] | undefined)?.join(' ') ??
                        '')
                      : String(bulkPatch[key] ?? '')
                  }
                  onChange={(e) =>
                    setBulkPatch((old) => ({
                      ...old,
                      [key]:
                        key === 'hashtags'
                          ? e.target.value
                              .split(/[\s,]+/)
                              .map((t) => t.replace(/^#/, ''))
                              .filter(Boolean)
                          : e.target.value,
                    }))
                  }
                />
              </div>
            ))}
            {error && <p role="alert">{error}</p>}
            <Button type="submit" disabled={!Object.keys(bulkPatch).length}>
              Save selected metadata
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null)
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Swatch metadata</DialogTitle>
            <DialogDescription>
              Color values are approximate when sampled from a photograph.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <form
              className="flex flex-col gap-3"
              onSubmit={async (e) => {
                e.preventDefault()
                const saved = await patch([editing.id], {
                  name: editing.name,
                  brand: editing.brand,
                  hex: editing.hex,
                  productUrl: editing.productUrl || null,
                  notes: editing.notes,
                  hashtags: editing.hashtags,
                  altText: editing.altText,
                })
                if (saved) setEditing(null)
              }}
            >
              {(
                [
                  'name',
                  'brand',
                  'hex',
                  'productUrl',
                  'notes',
                  'altText',
                ] as const
              ).map((key) => (
                <label key={key} className="text-sm">
                  {
                    {
                      name: 'Color name',
                      brand: 'Brand',
                      hex: 'HEX',
                      productUrl: 'Product website',
                      notes: 'Notes',
                      altText: 'Alt text',
                    }[key]
                  }
                  <Input
                    value={editing[key] ?? ''}
                    onChange={(e) =>
                      setEditing({ ...editing, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
              <label className="text-sm">
                Hashtags
                <Input
                  value={editing.hashtags.join(' ')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      hashtags: e.target.value
                        .split(/[\s,]+/)
                        .map((t) => t.replace(/^#/, ''))
                        .filter(Boolean),
                    })
                  }
                />
              </label>
              {(() => {
                try {
                  const v = colorValues(parseColor(editing.hex))
                  return (
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {Object.entries(v).map(([key, value]) => (
                        <div key={key} className="contents">
                          <dt className="uppercase">{key}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  )
                } catch {
                  return <p className="text-xs">Enter a valid HEX color.</p>
                }
              })()}
              {error && <p role="alert">{error}</p>}

              {editing.imageItemId && (
                <SwatchImages
                  id={editing.imageItemId}
                  alt={editing.altText || editing.name}
                />
              )}
              <Button type="submit">Save metadata</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
function SwatchImages({ id, alt }: { id: string; alt: string }) {
  const [assets, setAssets] = useState<{ id: string }[]>([])
  return (
    <div>
      <Button
        type="button"
        variant="outline"
        onClick={async () => {
          const response = await fetch(`/api/media?item=${id}`)
          if (response.ok) setAssets((await response.json()).assets)
        }}
      >
        Show captured images
      </Button>
      <div className="grid grid-cols-2 gap-2">
        {assets.map((x) => (
          <img
            key={x.id}
            src={`/api/media?asset=${x.id}`}
            alt={alt}
            className="aspect-square rounded-lg object-contain"
          />
        ))}
      </div>
    </div>
  )
}
