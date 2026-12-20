import { useRef } from 'react'
import { ChevronLeft, ChevronRight, ImageIcon } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'

export type MediaSlide = {
  id: string
  mimeType: string
  altText: string | null
  disabledAt?: string | null
}

export function isVideo(slide: MediaSlide) {
  return slide.mimeType.startsWith('video/')
}

// The API supplies capture order. Keep that order within each media type.
export function videoFirst<T extends MediaSlide>(slides: T[]): T[] {
  return [...slides].sort((a, b) => Number(isVideo(b)) - Number(isVideo(a)))
}

export function mediaUrl(slide: MediaSlide, version?: string) {
  const params = new URLSearchParams({ asset: slide.id })
  if (slide.disabledAt) params.set('includeDisabled', '1')
  if (version) params.set('v', version)
  return `/api/media?${params}`
}

export function MediaSlider({
  slides,
  activeId,
  onSlideChange,
  label,
  fallbackAlt,
  emptyLabel,
  variant,
  eager = false,
  poster,
  version,
  onOpen,
}: {
  slides: MediaSlide[]
  activeId: string | null
  onSlideChange: (id: string) => void
  label: string
  fallbackAlt?: string | null
  emptyLabel: string
  variant: 'gallery' | 'dialog'
  eager?: boolean
  poster?: string
  version?: string
  onOpen?: () => void
}) {
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)
  const index = Math.max(
    0,
    slides.findIndex((slide) => slide.id === activeId),
  )
  const slide = slides[index]
  const multiple = slides.length > 1
  const gallery = variant === 'gallery'

  function step(direction: number) {
    const next = slides[index + direction]
    if (next) onSlideChange(next.id)
  }

  const visual = slide ? (
    isVideo(slide) ? (
      <video
        key={slide.id}
        aria-label={slide.altText || `Archived video ${index + 1}`}
        className="size-full object-contain"
        controls
        playsInline
        preload={gallery ? 'none' : 'metadata'}
        poster={poster}
        src={mediaUrl(slide, version)}
      />
    ) : (
      <img
        key={slide.id}
        src={mediaUrl(slide, version)}
        alt={slide.altText || fallbackAlt || `Archived image ${index + 1}`}
        loading={gallery && !eager ? 'lazy' : 'eager'}
        fetchPriority={eager && index === 0 ? 'high' : 'auto'}
        draggable={false}
        className="size-full object-contain"
      />
    )
  ) : (
    <span className="flex flex-col items-center gap-2 px-4 text-sm text-muted-foreground">
      <ImageIcon aria-hidden="true" className="size-8" />
      {emptyLabel}
    </span>
  )

  return (
    <section
      aria-label={label}
      aria-roledescription="carousel"
      className="min-w-0"
      onKeyDown={(event) => {
        if (
          !multiple ||
          (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') ||
          event.target instanceof HTMLVideoElement
        )
          return
        event.preventDefault()
        step(event.key === 'ArrowLeft' ? -1 : 1)
      }}
    >
      <div
        className={cn(
          'relative flex w-full items-center justify-center overflow-hidden bg-muted text-center',
          gallery
            ? 'aspect-square rounded-lg'
            : 'h-[min(58dvh,40rem)] min-h-48 bg-muted/60 lg:h-[min(68dvh,44rem)]',
          multiple && 'touch-pan-y',
        )}
        onTouchStart={(event) => {
          swiped.current = false
          const touch = event.touches[0]
          touchStart.current =
            multiple && event.touches.length === 1
              ? { x: touch.clientX, y: touch.clientY }
              : null
        }}
        onTouchCancel={() => {
          touchStart.current = null
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current
          touchStart.current = null
          if (!start || event.touches.length) return
          const touch = event.changedTouches[0]
          const x = touch.clientX - start.x
          const y = touch.clientY - start.y
          if (Math.abs(x) < 45 || Math.abs(x) <= Math.abs(y)) return
          swiped.current = true
          step(x < 0 ? 1 : -1)
        }}
      >
        {onOpen && (!slide || !isVideo(slide)) ? (
          <button
            type="button"
            aria-label="Open post details"
            className="flex size-full items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            onClick={(event) => {
              if (event.detail === 0 || !swiped.current) onOpen()
            }}
            onPointerDown={() => {
              swiped.current = false
            }}
          >
            {visual}
          </button>
        ) : (
          visual
        )}
      </div>
      {multiple && (
        <div className="flex items-center justify-center gap-3 px-2 py-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Previous media"
            aria-disabled={index === 0}
            className={cn(index === 0 && 'opacity-40')}
            onClick={() => step(-1)}
          >
            <ChevronLeft />
          </Button>
          <p
            aria-live="polite"
            aria-atomic="true"
            className="min-w-20 text-center text-xs tabular-nums text-muted-foreground"
          >
            {isVideo(slide) ? 'Video' : 'Image'} {index + 1} / {slides.length}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Next media"
            aria-disabled={index === slides.length - 1}
            className={cn(index === slides.length - 1 && 'opacity-40')}
            onClick={() => step(1)}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
    </section>
  )
}
