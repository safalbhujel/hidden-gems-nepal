'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { MapPin } from 'lucide-react'
import { canOptimizePlaceImage } from '@/lib/utils/media'

const MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const SLIDE_DURATION = 8000
// A landscape photo needs extra source width when it covers the tall mobile hero.
const HERO_SIZES = '(max-width: 1080px) 1080px, (max-width: 1406px) 91vw, 1280px'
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
  const sceneRef = useRef<HTMLDivElement>(null)
  const [photos, setPhotos] = useState<Record<string, { src: string; loaded: boolean }>>({})
  const [selectedSrc, setSelectedSrc] = useState<string>()
  const [inView, setInView] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const reducedMotion = useSyncExternalStore(
    subscribeToMotionPreference,
    () => window.matchMedia(MOTION_QUERY).matches,
    () => true,
  )

  const available = useMemo(() => slides.filter(({ src }) => photos[src]?.loaded), [slides, photos])
  const activeIndex = Math.max(0, available.findIndex(({ src }) => src === selectedSrc))
  const activeSlide = available[activeIndex] ?? FALLBACK
  const multiple = available.length > 1

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene || slides.length < 2) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer.observe(scene)
    return () => observer.disconnect()
  }, [slides.length])

  useEffect(() => {
    if (!multiple || hovered || focused || reducedMotion || !inView) return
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
  }, [activeIndex, available, focused, hovered, inView, multiple, reducedMotion])

  return (
    <>
      <div ref={sceneRef} className="home-hero-scene" aria-hidden="true">
        <Image
          src={FALLBACK.src}
          alt=""
          fill
          sizes={HERO_SIZES}
          quality={90}
          loading="eager"
          fetchPriority={slides.length ? 'low' : 'high'}
          className="home-hero-image"
          data-active={activeSlide === FALLBACK}
        />
        {slides.map(({ src, enhancedSrc }, index) => {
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
              fetchPriority={index === 0 ? 'high' : 'low'}
              className="home-hero-image"
              data-active={activeSlide.src === src && activeSlide !== FALLBACK}
              onLoad={() => {
                setPhotos((current) => ({ ...current, [src]: { src: displaySrc, loaded: true } }))
                setSelectedSrc((current) => current ?? src)
              }}
              onError={() => setPhotos((current) => ({ ...current, [src]: { src, loaded: false } }))}
            />
          )
        })}
      </div>

      <div
        className="home-photo-footer"
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
        onPointerLeave={() => setHovered(false)}
        onFocusCapture={() => setFocused(true)}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}
      >
        <div className="home-photo-caption">
          <MapPin aria-hidden="true" className="size-4 shrink-0" />
          {'slug' in activeSlide ? (
            <div className="min-w-0">
              <Link href={`/places/${activeSlide.slug}`} prefetch={false} className="home-photo-name">
                {activeSlide.name}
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
      </div>
    </>
  )
}
