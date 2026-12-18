import { Card, CardContent, CardHeader, CardFooter } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

export function GallerySkeleton() {
  return (
    <div role="status" aria-label="Loading gallery" aria-busy="true">
      <span className="sr-only">Loading saved items…</span>
      <div
        aria-hidden="true"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {Array.from({ length: 6 }, (_, index) => (
          <Card key={index} size="sm">
            <CardContent>
              <Skeleton className="aspect-square w-full rounded-lg" />
            </CardContent>
            <CardHeader className="gap-2">
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-5 w-3/4" />
            </CardHeader>
            <CardFooter className="justify-between border-0 bg-transparent px-3 py-2">
              <Skeleton className="size-8" />
              <Skeleton className="h-3 w-8" />
              <Skeleton className="size-8" />
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  )
}
