import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import type { LinkItem } from './link-dialog'

export function getPostHeading(item: LinkItem) {
  const title = item.title?.trim()
  const captionTitle = item.caption?.split('\n')[0].slice(0, 500).trim()
  const creator = item.creator && `@${item.creator.replace(/^@/, '')}`
  const heading = title && title !== captionTitle ? title : creator
  return { heading: heading || 'Saved post', creator }
}

export function PostMetadata({
  item,
  onHashtag,
}: {
  item: LinkItem
  onHashtag: (tag: string, mode: 'exact' | 'similar') => void
}) {
  return (
    <div className="flex flex-col gap-5">
      {item.caption && (
        <section
          aria-labelledby="post-description-heading"
          className="space-y-2"
        >
          <h3
            id="post-description-heading"
            className="text-xs font-medium text-muted-foreground"
          >
            Caption
          </h3>
          <p className="whitespace-pre-wrap break-words leading-relaxed">
            {item.caption}
          </p>
        </section>
      )}
      {!!item.hashtags?.length && (
        <section
          aria-labelledby="post-hashtags-heading"
          className="flex flex-col gap-2"
        >
          <h3
            id="post-hashtags-heading"
            className="text-xs font-medium text-muted-foreground"
          >
            Hashtags
          </h3>
          <div className="flex flex-wrap gap-2">
            {item.hashtags.map((tag) => (
              <DropdownMenu key={tag}>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 max-w-full rounded-full px-2.5 text-xs"
                      title={`#${tag}`}
                      aria-label={`Filter hashtag ${tag}`}
                    />
                  }
                >
                  <span className="truncate">#{tag}</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={() => onHashtag(tag, 'exact')}>
                      All matching #{tag}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onHashtag(tag, 'similar')}>
                      Similar hashtags containing {tag}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ))}
          </div>
        </section>
      )}
      {item.notes && (
        <section aria-label="Your notes" className="flex flex-col gap-2">
          <h3 className="text-xs font-medium text-muted-foreground">
            Your notes
          </h3>
          <p className="whitespace-pre-wrap break-words">{item.notes}</p>
        </section>
      )}
      <dl className="grid grid-cols-2 gap-4 border-t pt-4 text-xs">
        <div className="min-w-0">
          <dt className="text-muted-foreground">Collections</dt>
          <dd className="mt-1 break-words">
            {item.collections?.map((c) => c.name).join(', ') || 'Unfiled'}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Saved</dt>
          <dd className="mt-1">
            {new Date(item.savedAt).toLocaleDateString()}
          </dd>
        </div>
      </dl>
    </div>
  )
}
