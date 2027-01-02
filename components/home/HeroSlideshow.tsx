'use client'

import { Suspense, use, useCallback, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { usePrefersReducedMotion, useSitePreference } from '@/lib/site-preferences'
import Image, { getImageProps } from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { HERO_DEMO_PHOTOS, PHOTO_LICENSES, albumPages, turnPage, type HeroFrame, type HeroSlide } from '@/lib/utils/hero-photo'
import { canOptimizePlaceImage } from '@/lib/utils/media'
import './hero-book.css'

const COVER_HOLD_MS = 2100
const COVER_SUBTITLE = 'Uncover a quieter Nepal'
const SLIDE_DURATION = 5200
const FLIP_DURATION_MS = 950
const SWIPE_DISTANCE = 42
const REFRESH_INTERVAL = 60_000
const HERO_SIZES = '(max-width: 767px) 92vw, (max-width: 1406px) 51vw, 730px'
const [LEAD_PHOTO, ...DEMO_PHOTOS] = HERO_DEMO_PHOTOS
const PHOTO_OPTIONS = { fill: true, sizes: HERO_SIZES, quality: 90 } as const

interface PreparedPhoto {
  src: string
  unoptimized: boolean
}

interface Rotation {
  order: HeroFrame[]
  active: {
    frame: HeroFrame
    photo: PreparedPhoto
    animate: boolean
    direction: -1 | 1
  }
  previous?: PreparedPhoto
  flipId: number
}

const LEAD_ACTIVE = {
  frame: LEAD_PHOTO,
  photo: { src: LEAD_PHOTO.src, unoptimized: false },
  animate: false,
  direction: 1 as const,
}

function HeroPhotoLayer({ photo, priority = false }: { photo: PreparedPhoto; priority?: boolean }) {
  return (
    <Image
      {...PHOTO_OPTIONS}
      src={photo.src}
      alt=""
      unoptimized={photo.unoptimized}
      draggable={false}
      loading="eager"
      decoding="sync"
      fetchPriority={priority ? 'high' : undefined}
      className="home-hero-image"
    />
  )
}

async function decodePhoto(src: string, unoptimized = !canOptimizePlaceImage(src)): Promise<PreparedPhoto> {
  const { props } = getImageProps({ ...PHOTO_OPTIONS, src, alt: '', unoptimized })
  const image = new window.Image()
  if (props.sizes) image.sizes = props.sizes
  if (props.srcSet) image.srcset = props.srcSet
  image.src = props.src
  await image.decode()
  return { src, unoptimized }
}

function PagePhoto({ photo, half }: { photo: PreparedPhoto; half: 'left' | 'right' }) {
  return (
    <div className="home-hero-book-crop" data-crop={half}>
      <HeroPhotoLayer photo={photo} priority={photo.src === LEAD_PHOTO.src} />
    </div>
  )
}

function mergeSlides(rotation: Rotation, slides: HeroSlide[]): Rotation {
  const retained = albumPages(slides)
  if (retained.length === rotation.order.length && retained.every((slide, index) => {
    const previous = rotation.order[index]
    return slide.src === previous.src && slide.enhancedSrc === previous.enhancedSrc &&
      slide.name === previous.name && slide.district === previous.district && slide.slug === previous.slug && slide.pending === previous.pending
  })) return rotation

  const active = retained.find(({ src }) => src === rotation.active.frame.src)
  return active
    ? { order: retained, active: { ...rotation.active, frame: active }, previous: rotation.previous, flipId: rotation.flipId }
    : { order: retained, active: LEAD_ACTIVE, flipId: rotation.flipId }
}

function CatalogSlides({ slides, onLoad }: { slides: Promise<HeroSlide[]>; onLoad: (slides: HeroSlide[]) => void }) {
  const catalog = use(slides)
  useEffect(() => onLoad(catalog), [catalog, onLoad])
  return null
}

export function HeroSlideshow({ slides }: { slides: Promise<HeroSlide[]> }) {
  const [autoplay] = useSitePreference('photos')
  const instructionsId = useId()
  const sceneRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef<SVGCircleElement>(null)
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null)
  const photoLoads = useRef(new Map<string, Promise<PreparedPhoto | undefined>>())
  const navigation = useRef(0)
  const lastRefresh = useRef(0)
  const [rotation, setRotation] = useState<Rotation>(() => ({
    order: [LEAD_PHOTO, ...DEMO_PHOTOS],
    active: LEAD_ACTIVE,
    flipId: 0,
  }))
  const [settledFlipId, setSettledFlipId] = useState(0)
  const [cover, setCover] = useState<'intro' | 'closed' | 'open'>('intro')
  const coverOpen = cover === 'open'
  const [inView, setInView] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [captionFocused, setCaptionFocused] = useState(false)
  const [paused, setPaused] = useState(false)
  const reducedMotion = usePrefersReducedMotion()

  const { order, active, previous, flipId } = rotation
  const activeSlide = active.frame
  const activeIndex = order.findIndex(({ src }) => src === activeSlide.src)
  const multiple = order.length > 1
  const isFlipping = !reducedMotion && active.animate && Boolean(previous) && flipId !== settledFlipId

  const loadCatalog = useCallback((catalog: HeroSlide[]) => {
    const live = new Set([...HERO_DEMO_PHOTOS, ...catalog].map(({ src }) => src))
    for (const src of photoLoads.current.keys()) if (!live.has(src)) photoLoads.current.delete(src)
    setRotation((current) => mergeSlides(current, catalog))
  }, [])

  const prepare = useCallback((frame: HeroFrame) => {
    const cached = photoLoads.current.get(frame.src)
    if (cached) return cached

    const load = decodePhoto(frame.enhancedSrc ?? frame.src)
      .catch((error) => {
        if (!frame.enhancedSrc && !canOptimizePlaceImage(frame.src)) throw error
        return decodePhoto(frame.src, true)
      })
      .catch(() => {
        if (photoLoads.current.get(frame.src) !== load) return
        photoLoads.current.delete(frame.src)
        // Skip unavailable photos in both directions, including the last page.
        // The next catalog refresh can restore them.
        setRotation((current) => {
          if (frame.src === LEAD_PHOTO.src || frame.src === current.active.frame.src) return current
          return { ...current, order: current.order.filter((slide) => slide.src !== frame.src) }
        })
        return undefined
      })
    photoLoads.current.set(frame.src, load)
    return load
  }, [])

  const advance = useCallback(async (direction: -1 | 1, animate: boolean, keepPlaying?: () => boolean) => {
    const id = ++navigation.current
    let nextIndex = turnPage(coverOpen ? activeIndex : null, order.length, direction)
    while (nextIndex !== null) {
      const frame = order[nextIndex]
      const photo = frame.src === activeSlide.src ? active.photo : await prepare(frame)
      if (id !== navigation.current || (keepPlaying && !keepPlaying())) return
      if (photo) {
        setRotation((current) => {
          const currentFrame = current.order.find((slide) => slide.src === frame.src)
          if (!currentFrame) return current
          const shouldFlip = coverOpen && animate && currentFrame.src !== current.active.frame.src
          return {
            order: current.order,
            active: { frame: currentFrame, photo, animate: shouldFlip, direction },
            previous: shouldFlip ? current.active.photo : undefined,
            flipId: shouldFlip ? current.flipId + 1 : current.flipId,
          }
        })
        setCover('open')
        return
      }
      nextIndex = turnPage(nextIndex, order.length, direction)
    }

    // Keep the last photograph under the closing board until the next turn.
    setCover('closed')
    setPaused(true)
  }, [active.photo, activeIndex, activeSlide.src, coverOpen, order, prepare])

  useEffect(() => () => { navigation.current++ }, [])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= 0.5), { threshold: 0.5 })
    observer.observe(scene)
    return () => observer.disconnect()
  }, [])

  // Only the first arrival opens automatically, once the album is in view.
  useEffect(() => {
    if (cover !== 'intro' || !inView || reducedMotion || autoplay === 'off') return
    let timer: number | undefined
    function schedule() {
      window.clearTimeout(timer)
      if (!document.hidden) timer = window.setTimeout(() => setCover('open'), COVER_HOLD_MS)
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [autoplay, cover, inView, reducedMotion])

  useEffect(() => {
    if (!inView) return
    if (!lastRefresh.current) lastRefresh.current = Date.now()
    let request: AbortController | undefined

    async function refresh() {
      if (document.hidden || request || Date.now() - lastRefresh.current < REFRESH_INTERVAL) return
      const controller = new AbortController()
      request = controller
      lastRefresh.current = Date.now()
      try {
        const response = await fetch('/api/places/featured-photos', { signal: controller.signal })
        if (!response.ok) return
        const latest: HeroSlide[] = await response.json()
        if (controller.signal.aborted) return
        loadCatalog(latest)
      } catch {
        // Keep the current rotation when the catalog cannot be reached.
      } finally {
        request = undefined
      }
    }

    const timer = window.setInterval(refresh, REFRESH_INTERVAL)
    document.addEventListener('visibilitychange', refresh)
    void refresh()
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      request?.abort()
    }
  }, [inView, loadCatalog])

  useEffect(() => {
    if (!coverOpen || !multiple || dragging || captionFocused || paused || reducedMotion || autoplay === 'off' || !inView) return
    let timer: number | undefined
    let countdown: Animation | undefined
    let playback = 0

    function schedule() {
      window.clearTimeout(timer)
      countdown?.cancel()
      const session = ++playback
      if (document.hidden) return
      for (const frame of order.slice(activeIndex + 1, activeIndex + 3)) void prepare(frame)
      timer = window.setTimeout(() => {
        void advance(1, true, () => session === playback && !document.hidden)
      }, SLIDE_DURATION)
      countdown = progressRef.current?.animate(
        [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
        { duration: SLIDE_DURATION, fill: 'forwards' },
      )
    }

    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      playback++
      window.clearTimeout(timer)
      countdown?.cancel()
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [activeIndex, advance, autoplay, captionFocused, coverOpen, dragging, inView, multiple, order, paused, prepare, reducedMotion])

  useEffect(() => {
    if (!isFlipping) return
    const target = flipId
    const fallback = window.setTimeout(() => {
      setSettledFlipId((current) => (current < target ? target : current))
    }, FLIP_DURATION_MS + 80)
    return () => window.clearTimeout(fallback)
  }, [flipId, isFlipping])

  function startSwipe(event: PointerEvent<HTMLDivElement>) {
    if (!multiple || !event.isPrimary || event.button !== 0 || swipe.current) return
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  function cancelSwipe(event: PointerEvent<HTMLDivElement>) {
    if (swipe.current?.id !== event.pointerId) return
    swipe.current = null
    setDragging(false)
  }

  function finishSwipe(event: PointerEvent<HTMLDivElement>) {
    const start = swipe.current
    if (!start || start.id !== event.pointerId) return
    cancelSwipe(event)

    const x = event.clientX - start.x
    const y = event.clientY - start.y
    if (!coverOpen && Math.hypot(x, y) < 8) {
      browse(1)
      return
    }
    if (Math.abs(x) < SWIPE_DISTANCE || Math.abs(x) <= Math.abs(y) * 1.25) return
    browse(x < 0 ? 1 : -1)
  }

  function browse(direction: -1 | 1) {
    setPaused(true)
    void advance(direction, !reducedMotion)
  }

  const forward = active.direction === 1
  const movingHalf = forward ? 'right' : 'left'
  const landingHalf = forward ? 'left' : 'right'
  return (
    <div
      ref={sceneRef}
      className="home-photo"
      data-cover={cover}
      role="group"
      aria-label={coverOpen ? 'Featured destination photos' : `HiddenGems Nepal. ${COVER_SUBTITLE}`}
      aria-describedby={multiple ? instructionsId : undefined}
      tabIndex={multiple ? 0 : undefined}
      onFocus={(event) => {
        if (cover === 'intro') setCover('closed')
        if (event.target === event.currentTarget) setPaused(true)
      }}
      onKeyDown={(event) => {
        if (!multiple) return
        if (event.target === event.currentTarget && !coverOpen && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          if (!event.repeat) browse(1)
        } else if (event.key === ' ' && event.target === event.currentTarget && !reducedMotion && autoplay === 'on') {
          event.preventDefault()
          if (!event.repeat) setPaused((value) => !value)
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          if (event.target !== event.currentTarget) event.currentTarget.focus({ preventScroll: true })
          browse(event.key === 'ArrowLeft' ? -1 : 1)
        }
      }}
    >
      <Suspense><CatalogSlides slides={slides} onLoad={loadCatalog} /></Suspense>
      {multiple && (
        <p id={instructionsId} className="sr-only">
          Swipe or drag left or right to browse photos. With a keyboard, use the arrow keys to browse.
          {coverOpen && !reducedMotion && autoplay === 'on' && (paused ? ' Press Space to resume autoplay.' : ' Press Space to pause autoplay.')}
        </p>
      )}
      <div className="home-photo-plane">
        <div
          className="home-hero-scene"
          aria-hidden="true"
          data-swipe={multiple}
          data-dragging={dragging}
          onPointerDown={startSwipe}
          onPointerUp={finishSwipe}
          onPointerCancel={cancelSwipe}
          onLostPointerCapture={cancelSwipe}
        >
          <div className="album-board album-right">
            <PagePhoto photo={active.photo} half="right" />
          </div>
          <div className="album-hinge">
            <div className="home-hero-cover">
              <div className="album-stamp">
                <Image src="/icons/hidden-gems-pin.svg" alt="" width={49} height={58} loading="eager" />
                <p>HiddenGems</p>
                <em>Nepal</em>
                <span>{COVER_SUBTITLE}</span>
              </div>
            </div>
            <div className="album-board album-left">
              <PagePhoto photo={active.photo} half="left" />
            </div>
          </div>

          {isFlipping && previous && coverOpen && (
            <div className="home-hero-book" key={flipId}
              style={{ '--hero-page-turn-duration': `${FLIP_DURATION_MS}ms` } as CSSProperties}>
              <div className="album-still" data-half={landingHalf}>
                <PagePhoto photo={previous} half={landingHalf} />
              </div>
              <div className="album-cast" data-half={movingHalf} />
              <div className="home-hero-book-leaf" data-half={movingHalf}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) setSettledFlipId(flipId)
                }}>
                <div className="album-face" data-side="front">
                  <PagePhoto photo={previous} half={movingHalf} />
                </div>
                <div className="album-face" data-side="back">
                  <PagePhoto photo={active.photo} half={landingHalf} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="home-photo-footer">
        <div
          className="home-photo-caption"
          inert={!coverOpen}
          aria-live={paused || captionFocused || reducedMotion || autoplay === 'off' ? 'polite' : 'off'}
          onFocus={() => setCaptionFocused(true)}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setCaptionFocused(false) }}
        >
          {activeSlide.slug ? (
            <div className="min-w-0">
              <Link href={`/places/${encodeURIComponent(activeSlide.slug)}`} prefetch={false} className="home-photo-name">
                {activeSlide.name} <ArrowUpRight aria-hidden="true" className="inline size-3.5" />
              </Link>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {activeSlide.district && <p className="home-photo-district">{activeSlide.district}</p>}
                {activeSlide.pending && <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-950">Pending verification</span>}
              </div>
            </div>
          ) : (
            <div className="min-w-0">
              <p className="home-photo-name">{activeSlide.name}{activeSlide.district && `, ${activeSlide.district}`}</p>
              {activeSlide.credit && <p className="home-photo-credit">
                <a href={activeSlide.credit.source}>© {activeSlide.credit.author}</a>
                {' · '}
                <a href={PHOTO_LICENSES[activeSlide.credit.license]}>{activeSlide.credit.license}</a>
                {' · Resized for web'}
              </p>}
            </div>
          )}
        </div>
        {multiple && <div className="home-photo-controls" role="group" aria-label="Book controls">
          {coverOpen && <span className="album-folio">{String(activeIndex + 1).padStart(2, '0')} / {String(order.length).padStart(2, '0')}</span>}
          <button type="button" aria-label="Previous page" onClick={() => browse(-1)}><ChevronLeft aria-hidden="true" size={19} /></button>
          {coverOpen && !reducedMotion && autoplay === 'on' && (
            <button
              type="button"
              className="album-playback"
              aria-label={paused ? 'Play page turns' : 'Pause page turns'}
              title={paused ? 'Play page turns' : 'Pause page turns'}
              onClick={() => setPaused((value) => !value)}
            >
              <svg className="album-countdown" viewBox="0 0 44 44" aria-hidden="true">
                <circle ref={progressRef} cx="22" cy="22" r="21" pathLength="1" strokeDasharray="1" strokeDashoffset="1" />
              </svg>
              {paused ? <Play aria-hidden="true" size={16} /> : <Pause aria-hidden="true" size={16} />}
            </button>
          )}
          <button type="button" aria-label="Next page" onClick={() => browse(1)}><ChevronRight aria-hidden="true" size={19} /></button>
        </div>}
      </div>
    </div>
  )
}
