import { ExternalLink } from 'lucide-react'
import { instagramAuthorProfile } from '@/domain/items/collection-view'

export function AuthorProfileLink({
  author,
  sourceUrl,
  iconOnly = false,
}: {
  author?: string | null
  sourceUrl: string
  iconOnly?: boolean
}) {
  const label = author
    ? `@${author.trim().replace(/^@/, '')}`
    : 'Unknown author'
  const href = instagramAuthorProfile(author, sourceUrl)
  if (!href) return iconOnly ? null : <span>{label}</span>
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${label} on Instagram (new tab)`}
      title={`Open ${label} on Instagram`}
      className={
        iconOnly
          ? 'inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
          : 'inline-flex max-w-full items-center gap-1 text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
      }
    >
      {!iconOnly && <span className="break-all">{label}</span>}
      <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
    </a>
  )
}
