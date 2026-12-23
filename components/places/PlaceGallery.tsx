'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react'
import type { PlaceImage } from '@/lib/types/places'
import { cn } from '@/lib/utils'
import { canOptimizePlaceImage } from '@/lib/utils/media'

interface PlaceGalleryProps {
  images: PlaceImage[]
  placeName: string
}

export function PlaceGallery({ images, placeName }: PlaceGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [previousIndex, setPreviousIndex] = useState<number | null>(null)
  const [request, setRequest] = useState<number | null>(null)
  const [error, setError] = useState(false)
  const loadedPhotos = useRef(new Set<string>())
  const current = images[activeIndex] ?? images[0]
  const loading = request !== null && request !== activeIndex ? images[request] : undefined

  if (!current) {
    return (
      <div className="grid aspect-video place-items-center rounded-xl border bg-muted text-muted-foreground">
        <div className="flex items-center gap-2 text-sm font-medium">
          <ImageOff aria-hidden="true" className="size-5" /> No images yet
        </div>
      </div>
    )
  }

  function show(index: number) {
    if (index !== activeIndex) {
      setPreviousIndex(activeIndex)
      setActiveIndex(index)
    }
    setRequest(null)
  }

  function select(index: number) {
    setError(false)
    if (index === activeIndex || loadedPhotos.current.has(images[index].image_url)) {
      show(index)
      return
    }
    setRequest(index)
  }

  function step(direction: -1 | 1) {
    select(((request ?? activeIndex) + direction + images.length) % images.length)
  }

  const previous = previousIndex === null ? undefined : images[previousIndex]
  const layers = [...new Set([previous, current, loading])].filter((photo) => photo !== undefined)

  return (
    <div
      role="group"
      aria-label={placeName + ' photo gallery'}
      className="space-y-3"
      onKeyDown={(event) => {
        if (images.length > 1 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
          event.preventDefault()
          step(event.key === 'ArrowRight' ? 1 : -1)
        }
      }}
    >
      <div className="relative aspect-video overflow-hidden rounded-xl bg-muted">
        {layers.map((photo) => {
          const waiting = loading === photo
          const showing = current === photo
          return (
            <Image
              key={photo.id}
              src={photo.image_url}
              alt={showing ? placeName + ' — photo ' + (activeIndex + 1) : ''}
              fill
              sizes="(max-width: 640px) 94vw, (max-width: 1023px) 91vw, (max-width: 1400px) 63vw, 900px"
              unoptimized={!canOptimizePlaceImage(photo.image_url)}
              fetchPriority={activeIndex === 0 && showing ? 'high' : undefined}
              loading="eager"
              decoding="async"
              className={cn('gallery-photo object-cover', showing && 'gallery-photo-active', waiting && 'gallery-photo-pending')}
              onLoad={() => {
                loadedPhotos.current.add(photo.image_url)
                if (waiting && request !== null) show(request)
              }}
              onError={() => {
                loadedPhotos.current.delete(photo.image_url)
                if (waiting) setRequest(null)
                if (waiting || showing) setError(true)
              }}
            />
          )
        })}

        {images.length > 1 && (
          <>
            <p className="absolute top-3 right-3 z-2 rounded-md bg-black/70 px-2.5 py-1 text-xs font-semibold text-white tabular-nums" aria-live="polite">
              {activeIndex + 1} / {images.length}
            </p>
            <button type="button" onClick={() => step(-1)} aria-label="Previous image" className="gallery-arrow left-3">
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <button type="button" onClick={() => step(1)} aria-label="Next image" className="gallery-arrow right-3">
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
          </>
        )}
        {error && <p role="status" className="absolute right-3 bottom-3 left-3 z-2 rounded-md bg-black/70 px-3 py-2 text-sm text-white">This photo could not load.</p>}
      </div>

      {images.length > 1 && (
        <div className="flex flex-wrap justify-center gap-1 sm:justify-start sm:gap-2" aria-label="Choose a photo">
          {images.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => select(index)}
              aria-label={'View photo ' + (index + 1)}
              aria-current={index === activeIndex ? 'true' : undefined}
              className="gallery-thumbnail relative grid size-11 place-items-center overflow-hidden rounded-md border-2 border-transparent sm:h-16 sm:w-24 sm:aria-[current=true]:border-primary"
            >
              <span className={cn('size-2 rounded-full sm:hidden', index === activeIndex ? 'scale-150 bg-primary-ink' : 'bg-muted-foreground')} />
              <Image
                src={photo.image_url}
                alt=""
                loading="lazy"
                decoding="async"
                fill
                sizes="96px"
                unoptimized={!canOptimizePlaceImage(photo.image_url)}
                className="hidden object-cover sm:block"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
