import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import type { LinkItem } from './link-dialog'

export function PostMetadata({
  item,
  onHashtag,
}: {
  item: LinkItem
  onHashtag: (tag: string, mode: 'exact' | 'similar') => void
}) {
  const title = item.title?.trim()
  const captionTitle = item.caption?.split('\n')[0].slice(0, 500).trim()
  return (
    <div className="flex flex-col gap-5">
      {title && title !== captionTitle && (
        <section aria-label="Title" className="flex flex-col gap-2">
          <h3 className="font-medium">Title</h3>
          <p className="break-words">{title}</p>
        </section>
      )}
      <section
        aria-labelledby="post-description-heading"
        className="flex flex-col gap-2"
      >
        <h3 id="post-description-heading" className="font-medium">
          Description
        </h3>
        <div
          aria-label="Post content"
          role="region"
          tabIndex={0}
          className="max-h-48 overflow-y-auto overscroll-contain rounded-lg border bg-muted/30 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-h-64"
        >
          <p className="whitespace-pre-wrap break-words leading-relaxed">
            {item.caption || 'No description captured.'}
          </p>
        </div>
      </section>
      <section
        aria-labelledby="post-hashtags-heading"
        className="flex flex-col gap-2"
      >
        <h3 id="post-hashtags-heading" className="font-medium">
          Hashtags
        </h3>
        {item.hashtags?.length ? (
          <div className="flex flex-wrap gap-2">
            {item.hashtags.map((tag) => (
              <DropdownMenu key={tag}>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      className="max-w-full"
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
        ) : (
          <p className="text-muted-foreground">No hashtags.</p>
        )}
      </section>
      {item.notes && (
        <section aria-label="Your notes" className="flex flex-col gap-2">
          <h3 className="font-medium">Your notes</h3>
          <p className="whitespace-pre-wrap break-words">{item.notes}</p>
        </section>
      )}
      <dl className="grid grid-cols-2 gap-4 text-sm">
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
        <div className="col-span-2 min-w-0">
          <dt className="text-muted-foreground">Object ID</dt>
          <dd className="mt-1 break-all font-mono text-xs select-all">
            {item.id}
          </dd>
        </div>
      </dl>
    </div>
  )
}
