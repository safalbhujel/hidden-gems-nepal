'use client'

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, ChevronLeft, ChevronRight, MapPin, Pause, Play } from 'lucide-react'
import { PerspectiveCard } from '@/components/ui/perspective-card'
import { canOptimizePlaceImage } from '@/lib/utils/media'

const MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const SLIDE_DURATION = 8000
const HERO_SIZES = '(max-width: 767px) 92vw, (max-width: 1406px) 51vw, 730px'
const FALLBACK = { src: '/ghandruk.webp', name: 'Ghandruk', district: 'Kaski' }

export interface HeroSlide {
  src: string
  enhancedSrc?: string
  name: string
  district?: string
  slug: string
}

function subscribeToMotionPreference(callback: () => void) {
  const preference = window.matchMedia(MOTION_QUERY)
  preference.addEventListener('change', callback)
  return () => preference.removeEventListener('change', callback)
}

export function HeroSlideshow({ slides }: { slides: HeroSlide[] }) {
  const photosId = useId()
  const sceneRef = useRef<HTMLDivElement>(null)
  const [photos, setPhotos] = useState<Record<string, { src: string; loaded: boolean }>>({})
  const [selectedSrc, setSelectedSrc] = useState<string>()
  const [inView, setInView] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [paused, setPaused] = useState(false)
  const reducedMotion = useSyncExternalStore(
    subscribeToMotionPreference,
    () => window.matchMedia(MOTION_QUERY).matches,
    () => true,
  )

  const available = useMemo(() => [FALLBACK, ...slides.filter(({ src }) => photos[src]?.loaded)], [slides, photos])
  const activeIndex = Math.max(0, available.findIndex(({ src }) => src === selectedSrc))
  const activeSlide = available[activeIndex] ?? FALLBACK
  const multiple = available.length > 1

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene || slides.length === 0) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer.observe(scene)
    return () => observer.disconnect()
  }, [slides.length])

  useEffect(() => {
    if (!multiple || hovered || paused || reducedMotion || !inView) return
    let timer: number | undefined

    function schedule() {
      window.clearTimeout(timer)
      if (document.hidden) return
      timer = window.setTimeout(() => {
        setSelectedSrc(available[(activeIndex + 1) % available.length].src)
      }, SLIDE_DURATION)
    }

    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [activeIndex, available, hovered, inView, multiple, paused, reducedMotion])

  function step(direction: number) {
    setPaused(true)
    setSelectedSrc(available[(activeIndex + direction + available.length) % available.length].src)
  }

  return (
    <div
      ref={sceneRef}
      className="home-photo"
      role="group"
      aria-label="Featured destination photos"
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={(event) => { if (!event.target.closest('[data-photo-autoplay]')) setPaused(true) }}
      onKeyDown={(event) => {
        if (!multiple || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
        event.preventDefault()
        step(event.key === 'ArrowLeft' ? -1 : 1)
      }}
    >
      <PerspectiveCard>
        <div id={photosId} className="home-hero-scene" aria-hidden="true">
          <Image
            src={FALLBACK.src}
            alt=""
            fill
            sizes={HERO_SIZES}
            quality={90}
            loading="eager"
            fetchPriority="high"
            className="home-hero-image"
            data-active={activeSlide === FALLBACK}
          />
          {slides.map(({ src, enhancedSrc }) => {
            const displaySrc = photos[src]?.src ?? enhancedSrc ?? src
            return (
              <Image
                key={src}
                src={displaySrc}
                alt=""
                fill
                sizes={HERO_SIZES}
                quality={90}
                unoptimized={displaySrc === src && !canOptimizePlaceImage(src)}
                loading="eager"
                fetchPriority="low"
                className="home-hero-image"
                data-active={activeSlide.src === src && activeSlide !== FALLBACK}
                onLoad={() => {
                  setPhotos((current) => ({ ...current, [src]: { src: displaySrc, loaded: true } }))
                }}
                onError={() => {
                  if (displaySrc !== src) {
                    setPhotos((current) => ({ ...current, [src]: { src, loaded: false } }))
                  }
                }}
              />
            )
          })}
        </div>
      </PerspectiveCard>

      <div className="home-photo-footer">
        <div className="home-photo-caption" aria-live={paused || reducedMotion ? 'polite' : 'off'}>
          <MapPin aria-hidden="true" className="size-4 shrink-0" />
          {'slug' in activeSlide ? (
            <div className="min-w-0">
              <Link href={`/places/${activeSlide.slug}`} prefetch={false} className="home-photo-name">
                {activeSlide.name} <ArrowUpRight aria-hidden="true" className="inline size-3.5" />
              </Link>
              {activeSlide.district && <p className="home-photo-credit truncate">{activeSlide.district}</p>}
            </div>
          ) : (
            <div>
              <p className="font-semibold">{FALLBACK.name}, {FALLBACK.district}</p>
              <p className="home-photo-credit">
                <a href="https://commons.wikimedia.org/wiki/File:Ghandruk1_village.jpg">Utsab Raj Giri</a>
                {' · '}
                <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>
                {' · Resized and cropped'}
              </p>
            </div>
          )}
        </div>
        {multiple && (
          <div className="home-photo-controls" role="group" aria-label="Slideshow controls">
            <button type="button" aria-label="Previous featured photo" aria-controls={photosId} onClick={() => step(-1)}>
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <span className="home-photo-count" aria-label={`Photo ${activeIndex + 1} of ${available.length}`}>
              {activeIndex + 1} / {available.length}
            </span>
            <button type="button" aria-label="Next featured photo" aria-controls={photosId} onClick={() => step(1)}>
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
            {!reducedMotion && (
              <button type="button" data-photo-autoplay aria-label={paused ? 'Play featured slideshow' : 'Pause featured slideshow'} aria-controls={photosId} onClick={() => setPaused((value) => !value)}>
                {paused ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
