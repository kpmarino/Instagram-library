import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/components/ui/collapsible'
import { Button } from '@/components/ui/button'
import { AuthorProfileLink } from './author-profile-link'

export function LibraryGroup({
  label,
  grouped,
  count,
  loaded,
  author,
  sourceUrl,
  children,
  open,
  onOpenChange,
}: {
  label: string
  grouped: boolean
  count: number
  loaded: number
  author?: string | null
  sourceUrl: string
  children: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  if (!grouped) return <section aria-label={label}>{children}</section>
  return (
    <Collapsible
      open={open}
      onOpenChange={onOpenChange}
      render={<section aria-label={label} />}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center gap-1 border-b pb-2">
        <h2 className="min-w-0 flex-1 text-base font-semibold">
          <CollapsibleTrigger
            render={
              <Button
                variant="ghost"
                className="group h-auto min-h-9 w-full justify-start gap-2 px-1 py-1 text-left text-base font-semibold whitespace-normal"
              />
            }
          >
            <ChevronDown
              aria-hidden="true"
              className="size-4 shrink-0 -rotate-90 transition-transform group-aria-expanded:rotate-0 motion-reduce:transition-none"
            />
            <span className="min-w-0 break-all">{label}</span>
          </CollapsibleTrigger>
        </h2>
        {author && (
          <AuthorProfileLink author={author} sourceUrl={sourceUrl} iconOnly />
        )}
        <span className="shrink-0 text-xs text-muted-foreground">
          {loaded} of {count} items loaded
        </span>
      </div>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  )
}
