import {
  collectionGroupOpen,
  collectionGroupPatch,
  collectionAllGroupsPatch,
} from '@/domain/items/collection-view'
import { useCollectionView } from '@/hooks/use-collection-view'
import { LibraryGroup } from './library-group'
import { PostDateFilter } from './post-date-filter'
import {
  itemGroupOptions,
  itemGroupLabel,
  groupLibraryItems,
  type ItemGroup,
  type ItemGroupCount,
  type PostDateRange,
} from '@/domain/items/browsing'
import { FullRefreshDialog } from './full-refresh-dialog'
import { itemSortOptions, type ItemSort } from '@/domain/items/sorting'
import { MoreHorizontal } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu'
import { AccountNavigation } from './account-navigation'
import { BuildBranch } from './build-branch'
import { ColorPanel } from './color-panel'
import { BulkEditDialog } from './bulk-edit-dialog'
import { pageNumbers } from '@/domain/items/pagination'
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationEllipsis,
} from '@/components/ui/pagination'
import { CollectionMenu } from './collection-menu'
import { CaptureQueue } from './capture-queue'
import { useEffect, useState, useRef } from 'react'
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
import { GallerySkeleton } from './gallery-skeleton'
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
  const [filter, setFilter] = useState('all')
  const [mediaType, setMediaType] = useState('all')
  const [archiveFilter, setArchiveFilter] = useState('all')
  const [captureProgress, setCaptureProgress] = useState('')
  const visibleItems = useRef<LinkItem[]>([])
  visibleItems.current = items
  async function refreshCapturedCards() {
    if (captureNeedsReload.current) {
      setPage(0)
      setRevision((revision) => revision + 1)
      return
    }
    const snapshot = visibleItems.current
    const requestQuery = currentLibraryQuery.current
    try {
      const results = await Promise.all(
        Array.from({ length: Math.ceil(snapshot.length / 250) }, (_, i) =>
          libraryRequest('', {
            action: 'items-read',
            input: {
              ids: snapshot.slice(i * 250, (i + 1) * 250).map((x) => x.id),
            },
          }),
        ),
      )
      if (requestQuery !== currentLibraryQuery.current) return
      const updates = new Map<string, LinkItem>(
        results
          .flatMap((x) => x.items)
          .map((item: LinkItem) => [item.id, item]),
      )
      setItems((current) => current.map((item) => updates.get(item.id) ?? item))
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) expire()
      else
        setError(
          'Capture progress updated, but library cards could not refresh. Retry by refreshing the library.',
        )
    }
  }
  const [selected, setSelected] = useState<string[]>([])
  const [bulkKind, setBulkKind] = useState<'move' | 'edit' | 'trash' | null>(
    null,
  )
  const [colorOpen, setColorOpen] = useState(false)
  const [matchImage, setMatchImage] = useState<string | undefined>()
  async function patchItem(id: string, patch: Record<string, unknown>) {
    try {
      await libraryRequest('', {
        action: 'items-bulk',
        input: { ids: [id], kind: 'edit', patch },
      })
      setPage(0)
      setRevision((r) => r + 1)
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const [collection, setCollection] = useState('all')
  const collectionView = useCollectionView(collection)
  const { groupBy, sort, setView } = collectionView
  const [groups, setGroups] = useState<ItemGroupCount[]>([])
  const [loadedLibraryQuery, setLoadedLibraryQuery] = useState<string | null>(
    null,
  )
  const [postDates, setPostDates] = useState<PostDateRange>({
    from: '',
    to: '',
  })
  // Queue polling retains the mount callback; read current browsing mode through a stable ref.
  const captureNeedsReload = useRef(false)
  captureNeedsReload.current =
    groupBy !== 'none' || !!postDates.from || !!postDates.to
  const [browseMode, setBrowseMode] = useState('infinite')
  const [totalPages, setTotalPages] = useState(1)
  const [total, setTotal] = useState(0)
  const sentinel = useRef<HTMLDivElement>(null)
  const pageRequestPending = useRef(false)
  function loadMore() {
    if (pageRequestPending.current) return
    pageRequestPending.current = true
    setPage((p) => p + 1)
  }
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [dialog, setDialog] = useState<LinkItem | null | undefined>(undefined)
  const [signingOut, setSigningOut] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [preferVideo, setPreferVideo] = useState(false)
  const [mediaItem, setMediaItem] = useState<LinkItem | null>(null)
  useEffect(() => {
    if (!authenticated) return
    const id = new URLSearchParams(window.location.search).get('recover')
    if (!id || !/^[a-f0-9-]{36}$/.test(id)) return
    let cancelled = false
    libraryRequest('', { action: 'items-read', input: { ids: [id] } })
      .then((result) => {
        if (!cancelled && result.items[0]) setMediaItem(result.items[0])
      })
      .catch(() => {
        if (!cancelled) setError('Unable to open recovery object.')
      })
    return () => {
      cancelled = true
    }
  }, [authenticated])
  const [collections, setCollections] = useState<Collection[]>([])
  const [hashtag, setHashtag] = useState('')
  const [hashtagMode, setHashtagMode] = useState<'exact' | 'similar'>('exact')
  const libraryQuery = `q=${encodeURIComponent(query)}&collection=${collection}&hashtagMode=${hashtagMode}&hashtag=${encodeURIComponent(hashtag)}&filter=${filter}&mediaType=${mediaType}&archiveFilter=${archiveFilter}&sort=${sort}&groupBy=${groupBy}&dateFrom=${postDates.from}&dateTo=${postDates.to}`
  const currentLibraryQuery = useRef(libraryQuery)
  currentLibraryQuery.current = libraryQuery
  useEffect(() => {
    setSelected([])
  }, [
    query,
    collection,
    hashtag,
    hashtagMode,
    filter,
    mediaType,
    archiveFilter,
    postDates,
    groupBy,
  ])
  const [hashtags, setHashtags] = useState<{ tag: string; count: number }[]>([])
  const [totals, setTotals] = useState({ all: 0, unfiled: 0 })
  const [collectionDialog, setCollectionDialog] = useState<
    LinkItem | null | undefined
  >(undefined)
  const [fullRefreshIds, setFullRefreshIds] = useState<string[] | null>(null)
  const [pacingEnabled, setPacingEnabled] = useState(true)
  const [refreshBusy, setRefreshBusy] = useState(false)
  async function refreshCapture(ids: string[], videoOnly = false) {
    setRefreshBusy(true)
    setError('')
    setNotice('')
    let queued = 0
    let alreadyQueued = 0
    let excluded = 0
    try {
      for (let offset = 0; offset < ids.length; offset += 250) {
        const result = await libraryRequest('', {
          action: 'queue-capture',
          input: {
            ids: ids.slice(offset, offset + 250),
            refresh: !videoOnly,
            videoOnly,
            pacingEnabled,
          },
        })
        if (result.duplicate) alreadyQueued += result.total
        else queued += result.total
        excluded += result.excluded
      }
      setNotice(
        [
          queued
            ? `${videoOnly ? 'Video download' : 'Capture refresh'} queued for ${queued} post(s).`
            : '',
          alreadyQueued ? `${alreadyQueued} post(s) already queued.` : '',
          excluded
            ? `${excluded} selected post(s) were no longer eligible.`
            : '',
        ]
          .filter(Boolean)
          .join(' '),
      )
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) expire()
      else {
        if (queued + alreadyQueued)
          setNotice(`${queued + alreadyQueued} post(s) are in the queue.`)
        setError((e as Error).message)
      }
    } finally {
      if (queued + alreadyQueued) {
        setPacingEnabled(true)
        window.dispatchEvent(new Event('library-capture-queued'))
      }
      setRefreshBusy(false)
    }
  }
  function created(c: Collection) {
    setCollections((prev) =>
      [...prev, c].sort(
        (a, b) =>
          Number(!!b.pinned) - Number(!!a.pinned) ||
          a.name.localeCompare(b.name),
      ),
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
    setPostDates({ from: '', to: '' })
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
  const signedOut = authenticated === false
  useEffect(() => {
    if (signedOut) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    pageRequestPending.current = true
    setError('')
    const timer = setTimeout(
      () => {
        libraryRequest(
          `?${libraryQuery}&page=${page}`,
          undefined,
          controller.signal,
        )
          .then((data) => {
            if (controller.signal.aborted) return
            setAuthenticated(true)
            setItems((prev) =>
              browseMode === 'infinite' && page > 0
                ? [
                    ...new Map(
                      [...prev, ...data.items].map((item) => [item.id, item]),
                    ).values(),
                  ]
                : data.items,
            )
            setLoadedLibraryQuery(libraryQuery)
            setGroups(data.groups ?? [])
            setTotalPages(data.totalPages)
            setTotal(data.total)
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
            if (!controller.signal.aborted) {
              pageRequestPending.current = false
              setLoading(false)
            }
          })
      },
      query ? 250 : 0,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [signedOut, page, revision, browseMode, libraryQuery, query])
  useEffect(() => {
    if (
      browseMode !== 'infinite' ||
      !hasMore ||
      loading ||
      !authenticated ||
      !sentinel.current ||
      error
    )
      return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect()
          loadMore()
        }
      },
      { rootMargin: '100px' },
    )
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [browseMode, hasMore, loading, authenticated, error, page])
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-8 sm:px-10 sm:py-10 2xl:max-w-[120rem]">
      <header className="flex flex-nowrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-xl font-semibold tracking-tight sm:text-2xl">
            Personal Library
          </p>
          <BuildBranch />
        </div>
        {authenticated === null && (
          <Skeleton aria-label="Loading account" className="h-8 w-28" />
        )}
        {authenticated && (
          <AccountNavigation
            onSignOut={async () => {
              if (signingOut) return
              setSigningOut(true)
              try {
                await libraryRequest('', { action: 'logout' })
                expire()
              } catch {
                setError('Unable to sign out. Try again.')
              } finally {
                setSigningOut(false)
              }
            }}
          />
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
                Your saved inspiration, all in one place.
              </p>
            </div>
            <div className="flex gap-2">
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
          {authenticated === null && (
            <section
              aria-label="Loading capture queue"
              aria-busy="true"
              className="rounded-lg border"
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                <Button
                  disabled
                  variant="ghost"
                  className="order-1 min-w-0 justify-start"
                >
                  Media capture queue <span aria-hidden="true">+</span>
                </Button>
                <span className="order-3 col-span-2 px-2 text-xs text-muted-foreground sm:order-2 sm:col-span-1">
                  Loading…
                </span>
              </div>
            </section>
          )}
          {authenticated && (
            <CaptureQueue
              pacingEnabled={pacingEnabled}
              onPacingChange={setPacingEnabled}
              scope={collection}
              sort={sort}
              onProgress={setCaptureProgress}
              name={
                collection === 'all'
                  ? 'All items'
                  : collection === 'unfiled'
                    ? 'Unfiled'
                    : collections.find((c) => c.id === collection)?.name ||
                      'Collection'
              }
              onExpired={expire}
              onCaptured={() => void refreshCapturedCards()}
            />
          )}
          <div className="grid gap-5 md:grid-cols-[11rem_1fr]">
            <aside className="flex flex-col gap-3" aria-label="Collections">
              <h2 className="font-medium">Collections</h2>
              {[
                {
                  id: 'all',
                  name: 'All items',
                  count: authenticated === null ? '—' : totals.all,
                },
                {
                  id: 'unfiled',
                  name: 'Unfiled',
                  count: authenticated === null ? '—' : totals.unfiled,
                },
                ...collections,
              ].map((c) => (
                <div key={c.id} className="flex items-center gap-1">
                  <Button
                    className="min-w-0 flex-1 justify-between"
                    variant={collection === c.id ? 'secondary' : 'ghost'}
                    aria-pressed={collection === c.id}
                    disabled={!authenticated}
                    onClick={() => {
                      setCollection(c.id)
                      setPage(0)
                      setNotice('')
                    }}
                  >
                    <span className="truncate">
                      {'favorite' in c && c.favorite ? '♡ ' : ''}
                      {'pinned' in c && c.pinned ? '📌 ' : ''}
                      {c.name}
                    </span>
                    <span>{c.count}</span>
                  </Button>
                  {c.id !== 'all' && c.id !== 'unfiled' && (
                    <CollectionMenu
                      collection={c as Collection}
                      collections={collections}
                      onQuickAdd={() => {
                        setCollection(c.id)
                        setBulkOpen(true)
                      }}
                      onChanged={(deleted) => {
                        if (deleted && collection === c.id) setCollection('all')
                        setRevision((r) => r + 1)
                      }}
                      onExpired={expire}
                    />
                  )}
                </div>
              ))}
              <Button
                variant="outline"
                disabled={!authenticated}
                onClick={() => setCollectionDialog(null)}
              >
                New collection
              </Button>
            </aside>
            <div className="flex min-w-0 flex-col gap-4">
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
              <PostDateFilter
                value={postDates}
                disabled={!authenticated}
                onChange={(dates) => {
                  setPostDates(dates)
                  setPage(0)
                  setNotice('')
                }}
              />
              <div
                role="region"
                aria-label="Library filters"
                className="flex flex-wrap items-center gap-2"
              >
                <NativeSelect
                  className="w-40 grow sm:grow-0"
                  aria-label="Filter by hashtag"
                  value={hashtag}
                  onChange={(e) => {
                    ;(setHashtag(e.target.value), setHashtagMode('exact'))
                    setPage(0)
                  }}
                  disabled={!authenticated}
                >
                  <NativeSelectOption value="">All hashtags</NativeSelectOption>
                  {hashtag && !hashtags.some((h) => h.tag === hashtag) && (
                    <NativeSelectOption value={hashtag}>
                      #{hashtag}
                    </NativeSelectOption>
                  )}
                  {hashtags.map((h) => (
                    <NativeSelectOption key={h.tag} value={h.tag}>
                      #{h.tag} ({h.count})
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <NativeSelect
                  className="w-36 grow sm:grow-0"
                  aria-label="Filter item status"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value)
                    setPage(0)
                  }}
                >
                  {['all', 'favorites', 'done', 'used'].map((x) => (
                    <NativeSelectOption key={x} value={x}>
                      {x === 'all'
                        ? 'All statuses'
                        : x.charAt(0).toUpperCase() + x.slice(1)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <NativeSelect
                  aria-label="Filter media type"
                  className="w-36 grow sm:grow-0"
                  value={mediaType}
                  onChange={(e) => {
                    setMediaType(e.target.value)
                    setPage(0)
                  }}
                >
                  <NativeSelectOption value="all">All media</NativeSelectOption>
                  <NativeSelectOption value="video">Video</NativeSelectOption>
                  <NativeSelectOption value="non-video">
                    Non-video
                  </NativeSelectOption>
                  <NativeSelectOption value="unknown">
                    Unknown type
                  </NativeSelectOption>
                </NativeSelect>
                <NativeSelect
                  aria-label="Filter archive status"
                  className="w-40 shrink-0"
                  value={archiveFilter}
                  onChange={(event) => {
                    setArchiveFilter(event.target.value)
                    setPage(0)
                  }}
                >
                  <NativeSelectOption value="all">
                    All archives
                  </NativeSelectOption>
                  <NativeSelectOption value="incomplete">
                    Incomplete posts
                  </NativeSelectOption>
                  <NativeSelectOption value="missing-video">
                    Missing video
                  </NativeSelectOption>
                </NativeSelect>
                <Button
                  variant="outline"
                  className="shrink-0"
                  disabled={loading || !authenticated}
                  onClick={() => setSelected(items.map((x) => x.id))}
                >
                  Select
                </Button>
                <Button
                  variant="outline"
                  className="shrink-0"
                  disabled={loading || !authenticated}
                  onClick={async () => {
                    try {
                      const x = await libraryRequest(
                        `?${libraryQuery}&select=all`,
                      )
                      if (currentLibraryQuery.current === libraryQuery)
                        setSelected(x.selectionIds)
                    } catch (e) {
                      if (currentLibraryQuery.current === libraryQuery)
                        setError((e as Error).message)
                    }
                  }}
                >
                  Select all
                </Button>
                <Button
                  variant="ghost"
                  className={selected.length ? 'shrink-0' : 'hidden'}
                  disabled={!selected.length}
                  onClick={() => setSelected([])}
                >
                  Clear selection
                </Button>
                <span
                  className="shrink-0 text-xs text-muted-foreground"
                  aria-live="polite"
                >
                  {selected.length ? `${selected.length} selected` : ''}
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={!selected.length}
                        aria-label={`Selected item actions (${selected.length})`}
                        className={selected.length ? 'shrink-0' : 'hidden'}
                      />
                    }
                  >
                    <MoreHorizontal />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuGroup>
                      <DropdownMenuLabel>
                        {selected.length} selected
                      </DropdownMenuLabel>
                      <DropdownMenuItem
                        onClick={() => {
                          setMatchImage(undefined)
                          setColorOpen(true)
                        }}
                      >
                        Color match selected
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={refreshBusy}
                        onClick={() => void refreshCapture(selected)}
                      >
                        Refresh capture selected
                      </DropdownMenuItem>
                      <DropdownMenuCheckboxItem
                        checked={pacingEnabled}
                        onCheckedChange={setPacingEnabled}
                      >
                        Use download pacing
                      </DropdownMenuCheckboxItem>
                      <DropdownMenuItem
                        onClick={() => setFullRefreshIds([...selected])}
                      >
                        Capture full carousels with helper
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setBulkKind('move')}>
                        Move selected
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setBulkKind('edit')}>
                        Edit selected
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => setBulkKind('trash')}
                      >
                        Move selected to Trash
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">
                  {authenticated === null ? 'Loading items…' : `${total} items`}
                </span>
                {archiveFilter !== 'all' && (
                  <Button
                    size="sm"
                    className="whitespace-normal"
                    disabled={loading || refreshBusy || !selected.length}
                    onClick={() =>
                      void refreshCapture(
                        selected,
                        archiveFilter === 'missing-video',
                      )
                    }
                  >
                    {archiveFilter === 'missing-video'
                      ? 'Queue video download'
                      : 'Queue redownload'}
                  </Button>
                )}
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <NativeSelect
                    aria-label="Group library items"
                    value={groupBy}
                    onChange={(event) => {
                      setView({ groupBy: event.target.value as ItemGroup })
                      setPage(0)
                      setSelected([])
                    }}
                  >
                    {itemGroupOptions.map((option) => (
                      <NativeSelectOption
                        key={option.value}
                        value={option.value}
                      >
                        {option.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <NativeSelect
                    aria-label="Sort library items"
                    value={sort}
                    onChange={(e) => {
                      setView({ sort: e.target.value as ItemSort })
                      setPage(0)
                      setSelected([])
                    }}
                  >
                    {itemSortOptions.map((option) => (
                      <NativeSelectOption
                        key={option.value}
                        value={option.value}
                      >
                        {option.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <NativeSelect
                    aria-label="Browse mode"
                    value={browseMode}
                    onChange={(e) => {
                      setBrowseMode(e.target.value)
                      setPage(0)
                    }}
                  >
                    <NativeSelectOption value="pages">
                      Numbered pages
                    </NativeSelectOption>
                    <NativeSelectOption value="infinite">
                      Infinite scrolling
                    </NativeSelectOption>
                  </NativeSelect>
                  {groupBy !== 'none' && (
                    <div
                      role="group"
                      aria-label="Group visibility"
                      className="flex gap-2"
                    >
                      <Button
                        variant="outline"
                        disabled={!authenticated}
                        onClick={() =>
                          setView((view) =>
                            collectionAllGroupsPatch(view, false),
                          )
                        }
                      >
                        Collapse all
                      </Button>
                      <Button
                        variant="outline"
                        disabled={!authenticated}
                        onClick={() =>
                          setView((view) =>
                            collectionAllGroupsPatch(view, true),
                          )
                        }
                      >
                        Expand all
                      </Button>
                    </div>
                  )}
                </div>
              </div>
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
              ) : loadedLibraryQuery !== libraryQuery ||
                (loading && !(browseMode === 'infinite' && page > 0)) ? (
                <GallerySkeleton />
              ) : !items.length ? (
                <Empty>
                  <EmptyHeader>
                    <EmptyTitle>
                      {query ||
                      collection !== 'all' ||
                      hashtag ||
                      archiveFilter !== 'all' ||
                      postDates.from ||
                      postDates.to ||
                      filter !== 'all' ||
                      mediaType !== 'all'
                        ? 'No matching items'
                        : 'No saved links yet'}
                    </EmptyTitle>
                    <EmptyDescription>
                      {query ||
                      collection !== 'all' ||
                      hashtag ||
                      archiveFilter !== 'all' ||
                      postDates.from ||
                      postDates.to ||
                      filter !== 'all' ||
                      mediaType !== 'all'
                        ? 'Try another filter, or add links to this collection.'
                        : 'Add a link to start your library.'}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div aria-label="Photo library" className="flex flex-col gap-6">
                  {(groupBy === 'none'
                    ? [{ key: null, items }]
                    : groupLibraryItems(items)
                  ).map((group) => (
                    <LibraryGroup
                      key={JSON.stringify([collection, groupBy, group.key])}
                      grouped={groupBy !== 'none'}
                      open={collectionGroupOpen(collectionView, group.key)}
                      onOpenChange={(open) =>
                        setView((view) =>
                          collectionGroupPatch(view, group.key, open),
                        )
                      }
                      label={
                        groupBy === 'none'
                          ? 'Saved items'
                          : itemGroupLabel(groupBy, group.key)
                      }
                      loaded={group.items.length}
                      count={
                        groups.find((entry) => entry.key === group.key)
                          ?.count ?? group.items.length
                      }
                      author={groupBy === 'author' ? group.key : undefined}
                      sourceUrl={
                        group.items.find((item) =>
                          /^https:\/\/(www\.)?instagram\.com\//.test(
                            item.canonicalUrl,
                          ),
                        )?.canonicalUrl ?? ''
                      }
                    >
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 min-[112rem]:grid-cols-5">
                        {group.items.map((item) => (
                          <PhotoCard
                            key={item.id}
                            item={item}
                            eager={items.indexOf(item) < 3}
                            selected={selected.includes(item.id)}
                            onSelect={() =>
                              setSelected((xs) =>
                                xs.includes(item.id)
                                  ? xs.filter((x) => x !== item.id)
                                  : [...xs, item.id].sort((a, b) => {
                                      const order = new Map(
                                        items.map((x, i) => [x.id, i]),
                                      )
                                      return (
                                        (order.get(a) ?? -1) -
                                        (order.get(b) ?? -1)
                                      )
                                    }),
                              )
                            }
                            onHashtag={(tag, mode) => {
                              setQuery('')
                              setHashtag(tag)
                              setHashtagMode(mode)
                              setCollection('all')
                              setPage(0)
                            }}
                            onPatch={(patch) => void patchItem(item.id, patch)}
                            onRefreshCapture={
                              item.canonicalUrl.includes('instagram.com/')
                                ? () => void refreshCapture([item.id])
                                : undefined
                            }
                            refreshBusy={refreshBusy}
                            pacingEnabled={pacingEnabled}
                            onPacingChange={setPacingEnabled}
                            onBrowserCapture={
                              item.canonicalUrl.includes('instagram.com/')
                                ? () => setFullRefreshIds([item.id])
                                : undefined
                            }
                            onDetails={() => {
                              setPreferVideo(false)
                              setMediaItem(item)
                            }}
                            onVideoDetails={() => {
                              setPreferVideo(true)
                              setMediaItem(item)
                            }}
                            onMove={() => setCollectionDialog(item)}
                            onEdit={() => setDialog(item)}
                          />
                        ))}
                      </div>
                    </LibraryGroup>
                  ))}
                </div>
              )}
              {authenticated && browseMode === 'pages' && (
                <div className="flex flex-col gap-3">
                  <p className="text-center text-sm text-muted-foreground">
                    Page {page + 1} of {totalPages}
                  </p>
                  <Pagination aria-label="Library pages">
                    <PaginationContent className="flex-wrap">
                      <PaginationItem>
                        <Button
                          variant="ghost"
                          disabled={loading || page === 0}
                          onClick={() => setPage((p) => p - 1)}
                        >
                          Previous
                        </Button>
                      </PaginationItem>
                      {pageNumbers(page + 1, totalPages).map((number, i) => (
                        <PaginationItem key={`${number}-${i}`}>
                          {number === 'ellipsis' ? (
                            <PaginationEllipsis />
                          ) : (
                            <Button
                              type="button"
                              size="icon"
                              disabled={loading}
                              variant={
                                page + 1 === number ? 'outline' : 'ghost'
                              }
                              aria-current={
                                page + 1 === number ? 'page' : undefined
                              }
                              aria-label={`Page ${number}`}
                              onClick={() => setPage(number - 1)}
                            >
                              {number}
                            </Button>
                          )}
                        </PaginationItem>
                      ))}
                      <PaginationItem>
                        <Button
                          variant="ghost"
                          disabled={loading || !hasMore}
                          onClick={() => setPage((p) => p + 1)}
                        >
                          Next
                        </Button>
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
              {authenticated && browseMode === 'infinite' && (
                <div
                  ref={sentinel}
                  className="flex flex-col items-center gap-3"
                >
                  <p className="text-sm text-muted-foreground">
                    {items.length} of {total} items loaded
                  </p>
                  {hasMore && (
                    <Button
                      variant="outline"
                      disabled={loading || !!error}
                      onClick={loadMore}
                    >
                      {loading ? 'Loading…' : 'Load more'}
                    </Button>
                  )}
                </div>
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
      {fullRefreshIds && authenticated && (
        <FullRefreshDialog
          ids={fullRefreshIds}
          onClose={() => {
            setFullRefreshIds(null)
            setPage(0)
            setRevision((r) => r + 1)
          }}
        />
      )}
      {mediaItem && authenticated && (
        <MediaDialog
          onHashtag={(tag, mode) => {
            setMediaItem(null)
            setQuery('')
            setCollection('all')
            setFilter('all')
            setHashtag(tag)
            setHashtagMode(mode)
            setPage(0)
          }}
          onMatch={(assetId) => {
            setMediaItem(null)
            setMatchImage(`/api/media?asset=${assetId}`)
            setColorOpen(true)
          }}
          item={mediaItem}
          preferVideo={preferVideo}
          onClose={() => {
            setMediaItem(null)
            setRevision((r) => r + 1)
          }}
          onExpired={expire}
        />
      )}
      {bulkOpen && authenticated && (
        <BulkDialog
          initialCollectionId={
            collection !== 'all' && collection !== 'unfiled' ? collection : ''
          }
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
      {bulkKind && (
        <BulkEditDialog
          ids={selected}
          kind={bulkKind}
          collections={collections}
          onClose={() => setBulkKind(null)}
          onSaved={() => {
            setBulkKind(null)
            setSelected([])
            setPage(0)
            setRevision((r) => r + 1)
          }}
        />
      )}
      {colorOpen && (
        <ColorPanel
          itemIds={matchImage ? [] : selected}
          imageUrl={matchImage}
          onClose={() => setColorOpen(false)}
        />
      )}
    </main>
  )
}
