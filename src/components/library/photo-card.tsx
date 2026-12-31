import { AuthorProfileLink } from './author-profile-link'
import {
  Video,
  Heart,
  Pin,
  MoreHorizontal,
  Eye,
  Pencil,
  FolderInput,
} from 'lucide-react'
import { cn } from 'cn'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card'
import {
  HoverCard,
  HoverCardTrigger,
  HoverCardContent,
} from '@/components/ui/hover-card'
import { useState } from 'react'
import { MediaSlider, mediaUrl, videoFirst } from './gallery-media-slider'
import type { LinkItem } from './link-dialog'
function itemName(item: LinkItem) {
  const url = new URL(item.canonicalUrl)
  return (
    item.title ||
    (item.creator
      ? `@${item.creator}`
      : url.pathname.replace(/^\/|\/$/g, '') || url.hostname)
  )
}
export function ItemDetails({ item }: { item: LinkItem }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="font-medium">{itemName(item)}</p>
      {item.title && item.creator && (
        <AuthorProfileLink
          author={item.creator}
          sourceUrl={item.canonicalUrl}
        />
      )}
      <p className="text-muted-foreground">
        {item.collections?.map((c) => c.name).join(', ') || 'Unfiled'} ·{' '}
        {item.archiveStatus === 'archived'
          ? 'Archived'
          : item.archiveStatus === 'partial'
            ? 'Partial capture'
            : 'Link only'}
      </p>
      {!!item.sourceMetadata?.publicCapture &&
        !(
          item.sourceMetadata?.browserCapture as
            { reachedEnd?: boolean } | undefined
        )?.reachedEnd && (
          <p className="text-muted-foreground">
            Public-page capture only. Open the post in the browser to capture
            carousel slides and larger images that its HTML does not expose.
          </p>
        )}
      {item.contentType === 'video' && !item.videoCount && (
        <p className="text-muted-foreground">Video post · video not captured</p>
      )}
      {!!item.assetCount && (
        <p>
          {item.assetCount} archived files
          {item.videoCount ? ` · ${item.videoCount} videos` : ''}
        </p>
      )}
      {item.caption && (
        <section
          aria-label="Post content"
          tabIndex={0}
          className="max-h-48 overflow-y-auto overscroll-contain rounded-lg border bg-muted/30 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-h-64"
        >
          <p className="whitespace-pre-wrap break-words">{item.caption}</p>
        </section>
      )}
      {!!item.hashtags?.length && (
        <p className="text-muted-foreground">
          {item.hashtags.map((t) => `#${t}`).join(' ')}
        </p>
      )}
      {item.notes && (
        <p className="whitespace-pre-wrap break-words">Notes: {item.notes}</p>
      )}
      <p className="text-muted-foreground">
        Saved {new Date(item.savedAt).toLocaleDateString()}
      </p>
      {!item.canonicalUrl.startsWith('https://local.invalid/') && (
        <a
          href={item.canonicalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all underline underline-offset-4"
        >
          Open original post
        </a>
      )}
    </div>
  )
}
export function PhotoCard({
  item,
  onDetails,
  onVideoDetails,
  onMove,
  onEdit,
  onRefreshCapture,
  onBrowserCapture,
  pacingEnabled = true,
  onPacingChange,
  refreshBusy,
  selected,
  onSelect,
  onPatch,
  onHashtag,
  eager = false,
}: {
  item: LinkItem
  eager?: boolean
  onHashtag?: (tag: string, mode: 'exact' | 'similar') => void
  onDetails: () => void
  onVideoDetails?: () => void
  onMove: () => void
  pacingEnabled?: boolean
  onPacingChange?: (value: boolean) => void
  onBrowserCapture?: () => void
  onRefreshCapture?: () => void
  refreshBusy?: boolean
  onEdit: () => void
  selected?: boolean
  onSelect?: () => void
  onPatch?: (patch: Record<string, unknown>) => void
}) {
  const name = itemName(item)
  const [activeId, setActiveId] = useState<string | null>(null)
  const slides = videoFirst(
    item.mediaSlides ??
      (item.previewAssetId
        ? [
            {
              id: item.previewAssetId,
              mimeType: 'image/unknown',
              altText: item.altText ?? null,
            },
          ]
        : []),
  )
  const version = item.updatedAt || item.savedAt
  const poster = slides.find((slide) => slide.id === item.previewAssetId)
  return (
    <article
      data-object-id={item.id}
      aria-label={`Saved item: ${name}`}
      className="min-w-0"
    >
      <Card
        size="sm"
        className="h-full transition-shadow hover:ring-primary/30"
      >
        <CardContent>
          <div className="relative">
            <label className="absolute left-2 top-2 z-10 flex size-8 items-center justify-center rounded-md bg-background/90 shadow-sm">
              <Checkbox
                checked={!!selected}
                onCheckedChange={onSelect}
                aria-label={`Select ${name}`}
              />
            </label>
            {(!!item.videoCount ||
              item.contentType === 'video' ||
              ['video-only', 'video-or-mixed', 'mixed'].includes(
                item.mediaClassification ?? '',
              )) && (
              <button
                type="button"
                className="absolute right-2 top-2 z-10 flex size-8 items-center justify-center rounded-md bg-foreground/85 text-background shadow-sm transition-colors hover:bg-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onClick={onVideoDetails ?? onDetails}
                aria-label={`Open video for ${name}`}
                title="Open video in details"
              >
                <Video className="size-4" aria-hidden="true" />
              </button>
            )}
            <MediaSlider
              slides={slides}
              activeId={activeId}
              onSlideChange={setActiveId}
              label={`Media for ${name}`}
              fallbackAlt={item.altText}
              emptyLabel="Link only"
              variant="gallery"
              eager={eager}
              version={version}
              poster={poster && mediaUrl(poster, version)}
              onOpen={onDetails}
            />
            <HoverCard>
              <HoverCardTrigger
                delay={350}
                closeDelay={150}
                render={
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="absolute right-12 top-2 z-10 bg-background/95 shadow-sm"
                    aria-label={`Details for ${name}`}
                    onClick={onDetails}
                  />
                }
              >
                <Eye />
              </HoverCardTrigger>
              <HoverCardContent
                className="w-80 max-w-[calc(100vw-1rem)]"
                side="right"
              >
                <ItemDetails item={item} />
              </HoverCardContent>
            </HoverCard>
          </div>
        </CardContent>
        <CardHeader>
          <CardTitle className="line-clamp-2 min-h-10" title={name}>
            {name}
          </CardTitle>
          <CardDescription
            className="h-5 truncate"
            title={item.hashtags?.map((t) => `#${t}`).join(' ')}
          >
            {item.hashtags?.length
              ? item.hashtags.map((t) => (
                  <DropdownMenu key={t}>
                    <DropdownMenuTrigger
                      render={
                        <button
                          className="mr-2 underline-offset-2 hover:underline"
                          aria-label={`Filter hashtag ${t}`}
                        />
                      }
                    >
                      #{t}
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onClick={() => onHashtag?.(t, 'exact')}>
                        All matching #{t}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => onHashtag?.(t, 'similar')}
                      >
                        Similar hashtags containing {t}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ))
              : '\u00a0'}
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex-nowrap justify-between gap-1 border-t-0 bg-transparent px-3 py-2">
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${item.pinned ? 'Unpin' : 'Pin'} ${name}`}
              aria-pressed={!!item.pinned}
              onClick={() => onPatch?.({ pinned: !item.pinned })}
            >
              <Pin className={cn(item.pinned && 'fill-current')} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${item.favorite ? 'Unfavorite' : 'Favorite'} ${name}`}
              aria-pressed={!!item.favorite}
              onClick={() => onPatch?.({ favorite: !item.favorite })}
            >
              <Heart className={cn(item.favorite && 'fill-current')} />
            </Button>
          </div>
          <span
            className="truncate text-xs text-muted-foreground"
            aria-label={`Status: ${item.workflow ?? 'new'}`}
          >
            {(item.workflow ?? 'new').toUpperCase()}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0"
                  aria-label={`Actions for ${name}`}
                />
              }
            >
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={onDetails}>
                  <Eye />
                  Details
                </DropdownMenuItem>
                {onRefreshCapture && (
                  <DropdownMenuItem
                    disabled={refreshBusy}
                    onClick={onRefreshCapture}
                  >
                    Refresh capture
                  </DropdownMenuItem>
                )}
                {onRefreshCapture && onPacingChange && (
                  <DropdownMenuCheckboxItem
                    checked={pacingEnabled}
                    onCheckedChange={onPacingChange}
                  >
                    Use download pacing
                  </DropdownMenuCheckboxItem>
                )}
                {onBrowserCapture && (
                  <DropdownMenuItem onClick={onBrowserCapture}>
                    Capture full carousel with helper
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={onEdit}>
                  <Pencil />
                  Edit metadata
                </DropdownMenuItem>
                <DropdownMenuItem onClick={onMove}>
                  <FolderInput />
                  Move to collection
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuLabel>Status</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={item.workflow ?? 'new'}
                  onValueChange={(workflow) => onPatch?.({ workflow })}
                >
                  {['new', 'done', 'used'].map((status) => (
                    <DropdownMenuRadioItem key={status} value={status}>
                      {status.toUpperCase()}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardFooter>
      </Card>
    </article>
  )
}
