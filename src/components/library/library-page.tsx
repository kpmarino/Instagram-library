import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
} from '@/components/ui/empty'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { PhotoCard } from './photo-card'
import { CollectionDialog } from './collection-dialog'
import type { Collection } from './collection-picker'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Login } from './login'
import { BulkDialog } from './bulk-dialog'
import { MediaDialog } from './media-dialog'
import { LinkDialog, type LinkItem } from './link-dialog'
import { ApiError, libraryRequest } from './api'
export function LibraryPage() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null)
  const [items, setItems] = useState<LinkItem[]>([])
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [dialog, setDialog] = useState<LinkItem | null | undefined>(undefined)
  const [signingOut, setSigningOut] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [mediaItem, setMediaItem] = useState<LinkItem | null>(null)
  const [collections, setCollections] = useState<Collection[]>([])
  const [collection, setCollection] = useState('all')
  const [hashtag, setHashtag] = useState('')
  const [hashtags, setHashtags] = useState<{ tag: string; count: number }[]>([])
  const [totals, setTotals] = useState({ all: 0, unfiled: 0 })
  const [collectionDialog, setCollectionDialog] = useState<
    LinkItem | null | undefined
  >(undefined)
  function created(c: Collection) {
    setCollections((prev) =>
      [...prev, c].sort((a, b) => a.name.localeCompare(b.name)),
    )
  }
  function viewLibrary() {
    setNotice('')
    setCollectionDialog(undefined)
    setCollection('all')
    setHashtag('')
    setMediaItem(null)
    setBulkOpen(false)
    setDialog(undefined)
    setQuery('')
    setPage(0)
    setRevision((r) => r + 1)
  }
  function expire() {
    setCollections([])
    setHashtags([])
    setTotals({ all: 0, unfiled: 0 })
    setCollectionDialog(undefined)
    setCollection('all')
    setHashtag('')
    setMediaItem(null)
    setAuthenticated(false)
    setItems([])
    setDialog(undefined)
    setBulkOpen(false)
    setNotice('')
    setError('')
  }
  useEffect(() => {
    if (authenticated === false) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError('')
    const timer = setTimeout(
      () => {
        libraryRequest(
          `?q=${encodeURIComponent(query)}&page=${page}&collection=${collection}&hashtag=${encodeURIComponent(hashtag)}`,
          undefined,
          controller.signal,
        )
          .then((data) => {
            setAuthenticated(true)
            setItems(data.items)
            setHasMore(data.hasMore)
            setCollections(data.collections)
            setHashtags(data.hashtags)
            setTotals(data.totals)
          })
          .catch((e) => {
            if (controller.signal.aborted) return
            if (e instanceof ApiError && e.status === 401) expire()
            else
              setError(e instanceof Error ? e.message : 'Unable to load links.')
          })
          .finally(() => {
            if (!controller.signal.aborted) setLoading(false)
          })
      },
      query ? 250 : 0,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [authenticated, query, page, revision, collection, hashtag])
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-8 sm:px-10 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-xl font-semibold tracking-tight sm:text-2xl">
          Personal Library
        </p>
        {authenticated && (
          <nav aria-label="Main navigation" className="flex items-center gap-2">
            <Button variant="secondary" onClick={viewLibrary}>
              Library
            </Button>
            <Button
              variant="outline"
              disabled={signingOut}
              onClick={async () => {
                setSigningOut(true)
                try {
                  await libraryRequest('', { action: 'logout' })
                  expire()
                } catch (e) {
                  if (e instanceof ApiError && e.status === 401) expire()
                  else setError('Unable to sign out. Try again.')
                } finally {
                  setSigningOut(false)
                }
              }}
            >
              Sign out
            </Button>
          </nav>
        )}
      </header>
      <Separator />
      {authenticated === false ? (
        <Login
          onSignedIn={() => {
            setAuthenticated(true)
            setRevision((r) => r + 1)
          }}
        />
      ) : (
        <section
          className="flex flex-col gap-6"
          aria-labelledby="library-heading"
        >
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex flex-col gap-2">
              <h1
                id="library-heading"
                className="text-3xl font-semibold tracking-tight"
              >
                Library
              </h1>
              <p className="text-sm text-muted-foreground">
                Your personal photo library. Hover over a card for details, or
                tap Details.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="outline"
                size="lg"
                disabled={!authenticated}
                onClick={() => {
                  setNotice('')
                  setBulkOpen(true)
                }}
              >
                Bulk add
              </Button>
              <Button
                size="lg"
                disabled={!authenticated}
                onClick={() => {
                  setNotice('')
                  setDialog(null)
                }}
              >
                Add link
              </Button>
            </div>
          </div>
          <div className="grid gap-6 md:grid-cols-[12rem_1fr]">
            <aside className="flex flex-col gap-3" aria-label="Collections">
              <h2 className="font-medium">Collections</h2>
              {[
                { id: 'all', name: 'All items', count: totals.all },
                { id: 'unfiled', name: 'Unfiled', count: totals.unfiled },
                ...collections,
              ].map((c) => (
                <Button
                  key={c.id}
                  variant={collection === c.id ? 'secondary' : 'ghost'}
                  className="justify-between"
                  aria-pressed={collection === c.id}
                  disabled={!authenticated}
                  onClick={() => {
                    setCollection(c.id)
                    setPage(0)
                    setNotice('')
                  }}
                >
                  <span className="truncate">{c.name}</span>
                  <span>{c.count}</span>
                </Button>
              ))}
              <Button
                variant="outline"
                disabled={!authenticated}
                onClick={() => setCollectionDialog(null)}
              >
                New collection
              </Button>
            </aside>
            <div className="flex min-w-0 flex-col gap-6">
              <div className="flex flex-wrap items-center gap-3">
                <NativeSelect
                  aria-label="Filter by hashtag"
                  value={hashtag}
                  onChange={(e) => {
                    setHashtag(e.target.value)
                    setPage(0)
                  }}
                  disabled={!authenticated}
                >
                  <NativeSelectOption value="">All hashtags</NativeSelectOption>
                  {hashtags.map((h) => (
                    <NativeSelectOption key={h.tag} value={h.tag}>
                      #{h.tag} ({h.count})
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <span className="text-sm text-muted-foreground">
                  {collection === 'all'
                    ? 'All items'
                    : collection === 'unfiled'
                      ? 'Unfiled'
                      : collections.find((c) => c.id === collection)?.name}
                </span>
              </div>
              <Input
                aria-label="Search saved links"
                placeholder="Search saved links…"
                type="search"
                maxLength={200}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(0)
                  setNotice('')
                }}
                disabled={!authenticated}
              />
              {notice && (
                <p role="status" className="text-sm text-muted-foreground">
                  {notice}
                </p>
              )}
              {error ? (
                <Alert variant="destructive">
                  <AlertDescription>
                    {error}{' '}
                    <Button
                      variant="outline"
                      onClick={() => setRevision((r) => r + 1)}
                    >
                      Retry
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : loading ? (
                <div
                  aria-label="Loading links"
                  aria-busy="true"
                  className="flex flex-col gap-3"
                >
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ) : !items.length ? (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>
                      {query || collection !== 'all' || hashtag
                        ? 'No matching items'
                        : 'No saved links yet'}
                    </EmptyTitle>
                    <EmptyDescription>
                      {query || collection !== 'all' || hashtag
                        ? 'Try another filter, or add links to this collection.'
                        : 'Add a link to start your library.'}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
                  aria-label="Photo library"
                >
                  {items.map((item) => (
                    <PhotoCard
                      key={item.id}
                      item={item}
                      onDetails={() => setMediaItem(item)}
                      onMove={() => setCollectionDialog(item)}
                      onEdit={() => setDialog(item)}
                    />
                  ))}
                </div>
              )}
              {!loading && authenticated && (page > 0 || hasMore) && (
                <nav
                  aria-label="Link pages"
                  className="flex items-center justify-end gap-3"
                >
                  <Button
                    variant="outline"
                    disabled={page === 0}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <span className="text-sm">Page {page + 1}</span>
                  <Button
                    variant="outline"
                    disabled={!hasMore}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </nav>
              )}
            </div>
          </div>
        </section>
      )}
      {collectionDialog !== undefined && authenticated && (
        <CollectionDialog
          item={collectionDialog}
          collections={collections}
          onCreated={created}
          onExpired={expire}
          onClose={() => {
            setCollectionDialog(undefined)
            setRevision((r) => r + 1)
          }}
          onMoved={() => {
            setCollectionDialog(undefined)
            setNotice('Collection updated.')
            setPage(0)
            setRevision((r) => r + 1)
          }}
        />
      )}
      {mediaItem && authenticated && (
        <MediaDialog
          item={mediaItem}
          onClose={() => {
            setMediaItem(null)
            setRevision((r) => r + 1)
          }}
          onExpired={expire}
        />
      )}
      {bulkOpen && authenticated && (
        <BulkDialog
          collections={collections}
          onCreated={created}
          onClose={() => setBulkOpen(false)}
          onViewLibrary={viewLibrary}
          onExpired={expire}
          onImported={() => {
            setQuery('')
            setPage(0)
            setRevision((r) => r + 1)
          }}
        />
      )}
      {dialog !== undefined && authenticated && (
        <LinkDialog
          item={dialog}
          onClose={() => setDialog(undefined)}
          onExpired={expire}
          onSaved={(created) => {
            setDialog(undefined)
            setNotice(
              created
                ? 'Saved.'
                : 'Already saved. Your existing title and notes were kept.',
            )
            setQuery('')
            setPage(0)
            setRevision((r) => r + 1)
          }}
        />
      )}
    </main>
  )
}
