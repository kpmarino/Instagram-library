import { useState } from 'react'
import { BrowserCapture } from './browser-capture'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
export function FullRefreshDialog({
  ids,
  onClose,
}: {
  ids: string[]
  onClose: () => void
}) {
  const [index, setIndex] = useState(0)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Force full-image refresh</DialogTitle>
          <DialogDescription>
            Post {index + 1} of {ids.length}. Use the browser helper on each
            selected post to capture every slide. Public-page previews cannot
            replace this step.
          </DialogDescription>
        </DialogHeader>
        <BrowserCapture key={ids[index]} itemId={ids[index]} fullRefreshOnly />
        <DialogFooter>
          <Button
            variant="outline"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            Previous post
          </Button>
          {index + 1 < ids.length ? (
            <Button onClick={() => setIndex(index + 1)}>
              Next post after attaching
            </Button>
          ) : (
            <Button onClick={onClose}>Back to library</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
