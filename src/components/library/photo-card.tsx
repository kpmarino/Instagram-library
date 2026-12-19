import {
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
import { useState } from 'react'
import { MediaSlider, mediaUrl, videoFirst } from './media-slider'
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
export function PhotoCard({
  item,
  onDetails,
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
}: {
  item: LinkItem
  onHashtag?: (tag: string, mode: 'exact' | 'similar') => void
  onDetails: () => void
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
  const posterSlide = slides.find((slide) => slide.id === item.previewAssetId)
  return (
    <article
      data-object-id={item.id}
      aria-label={`Saved item: ${name}`}
      className="min-w-0"
    >
      <Card size="sm" className="h-full">
        <CardContent>
          <div className="relative">
            <MediaSlider
              slides={slides}
              activeId={activeId}
              onSlideChange={setActiveId}
              label={`Media for ${name}`}
              fallbackAlt={item.altText}
              emptyLabel="Link only"
              variant="gallery"
              version={version}
              poster={posterSlide && mediaUrl(posterSlide, version)}
              onOpen={onDetails}
            />
            <label className="absolute left-2 top-2 flex size-8 items-center justify-center rounded-md bg-background/95 shadow-sm">
              <Checkbox
                checked={!!selected}
                onCheckedChange={onSelect}
                aria-label={`Select ${name}`}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="absolute right-2 top-2 bg-background/95 shadow-sm"
              aria-label={`Details for ${name}`}
              onClick={onDetails}
            >
              <Eye />
            </Button>
          </div>
        </CardContent>
        <CardHeader>
          <CardTitle className="truncate" title={name}>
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
        <CardFooter className="flex-nowrap justify-between gap-1">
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
