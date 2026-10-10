import { ImageIcon } from 'lucide-react'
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
      {item.title && item.creator && <p>@{item.creator}</p>}
      <p className="text-muted-foreground">
        {item.collections?.map((c) => c.name).join(', ') || 'Unfiled'} ·{' '}
        {item.archiveStatus === 'archived'
          ? 'Archived'
          : item.archiveStatus === 'partial'
            ? 'Partial capture'
            : 'Link only'}
      </p>
      {!!item.assetCount && (
        <p>
          {item.assetCount} archived files
          {item.videoCount ? ` · ${item.videoCount} videos` : ''}
        </p>
      )}
      {item.caption && (
        <p className="whitespace-pre-wrap break-words">{item.caption}</p>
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
      <a
        href={item.canonicalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all underline underline-offset-4"
      >
        Open original post
      </a>
    </div>
  )
}
export function PhotoCard({
  item,
  onDetails,
  onMove,
  onEdit,
}: {
  item: LinkItem
  onDetails: () => void
  onMove: () => void
  onEdit: () => void
}) {
  const name = itemName(item)
  return (
    <HoverCard>
      <HoverCardTrigger
        render={<article tabIndex={0} aria-label={`Saved item: ${name}`} />}
        delay={300}
        closeDelay={200}
      >
        <Card className="h-full">
          <CardContent>
            <button
              type="button"
              className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-muted focus-visible:outline-2 focus-visible:outline-ring"
              onClick={onDetails}
              aria-label={`Details for ${name}`}
            >
              {item.previewAssetId ? (
                <img
                  src={`/api/media?asset=${item.previewAssetId}`}
                  alt={`Archived preview of ${name}`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex flex-col items-center gap-3 text-muted-foreground">
                  <ImageIcon className="size-10" />
                  <span>
                    {item.assetCount
                      ? `${item.assetCount} archived files`
                      : 'Link only'}
                  </span>
                </span>
              )}
            </button>
          </CardContent>
          <CardHeader>
            <CardTitle className="truncate">{name}</CardTitle>
            <CardDescription className="truncate">
              {item.collections?.map((c) => c.name).join(', ') || 'Unfiled'}
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex-wrap gap-2">
            <Button variant="ghost" size="sm" onClick={onDetails}>
              Details
            </Button>
            <Button variant="ghost" size="sm" onClick={onMove}>
              Move
            </Button>
            <Button variant="ghost" size="sm" onClick={onEdit}>
              Edit
            </Button>
          </CardFooter>
        </Card>
      </HoverCardTrigger>
      <HoverCardContent className="max-h-96 w-80 overflow-y-auto" side="right">
        <ItemDetails item={item} />
      </HoverCardContent>
    </HoverCard>
  )
}
