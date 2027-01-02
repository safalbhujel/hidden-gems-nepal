'use client'

import { Suspense, use, useCallback, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { usePrefersReducedMotion, useSitePreference } from '@/lib/site-preferences'
import Image, { getImageProps } from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, Book, BookOpen, ChevronLeft, ChevronRight, MapPin, Pause, Play } from 'lucide-react'
import { HERO_DEMO_PHOTOS, PHOTO_LICENSES, shuffleHeroSlides, type HeroFrame, type HeroSlide } from '@/lib/utils/hero-photo'
import { canOptimizePlaceImage } from '@/lib/utils/media'

const SLIDE_DURATION = 2200
const FLIP_DURATION_MS = 600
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

function mergeSlides(rotation: Rotation, slides: HeroSlide[]): Rotation {
  const live = new Map<string, HeroFrame>([...HERO_DEMO_PHOTOS, ...slides].map((slide) => [slide.src, slide]))
  const retained: HeroFrame[] = []
  for (const previous of rotation.order) {
    const current = live.get(previous.src)
    if (current) retained.push(current)
    live.delete(previous.src)
  }

  const activeIndex = retained.findIndex(({ src }) => src === rotation.active.frame.src)
  const added = shuffleHeroSlides([...live.values()])
  retained.splice(activeIndex + 1, 0, ...added)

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
  const [hovered, setHovered] = useState(false)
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
      .catch(() => decodePhoto(frame.src, true))
      .catch(() => {
        if (photoLoads.current.get(frame.src) === load) photoLoads.current.delete(frame.src)
        return undefined
      })
    photoLoads.current.set(frame.src, load)
    return load
  }, [])

  const advance = useCallback(async (direction: -1 | 1, animate: boolean, keepPlaying?: () => boolean) => {
    const id = ++navigation.current
    let track = order
    let nextIndex = (activeIndex + direction + track.length) % track.length
    if (keepPlaying && nextIndex === 0) {
      track = shuffleHeroSlides(order)
      if (track[0].src === activeSlide.src) track.push(...track.splice(0, 1))
    }

    const failed = new Set<string>()
    for (let attempt = 0; attempt < track.length; attempt++) {
      const frame = track[nextIndex]
      const photo = frame.src === activeSlide.src ? active.photo : await prepare(frame)
      if (id !== navigation.current || (keepPlaying && !keepPlaying())) return
      if (photo) {
        setRotation((current) => {
          const currentFrame = current.order.find((slide) => slide.src === frame.src)
          if (!currentFrame) return current
          const currentOrder = current.order === order ? track : current.order
          const shouldFlip = animate && currentFrame.src !== current.active.frame.src
          return {
            order: currentOrder.filter((slide) => !failed.has(slide.src) || slide.src === LEAD_PHOTO.src),
            active: { frame: currentFrame, photo, animate: shouldFlip, direction },
            previous: shouldFlip ? current.active.photo : undefined,
            flipId: shouldFlip ? current.flipId + 1 : current.flipId,
          }
        })
        return
      }
      failed.add(frame.src)
      nextIndex = (nextIndex + direction + track.length) % track.length
    }
  }, [active.photo, activeIndex, activeSlide.src, order, prepare])

  useEffect(() => () => { navigation.current++ }, [])

  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= 0.5), { threshold: 0.5 })
    observer.observe(scene)
    return () => observer.disconnect()
  }, [])

  // Start the intro only once the book is visible. A manually closed cover stays put.
  useEffect(() => {
    if (cover !== 'intro' || !inView || reducedMotion || autoplay === 'off') return
    let timer: number | undefined
    function schedule() {
      window.clearTimeout(timer)
      if (!document.hidden) timer = window.setTimeout(() => setCover('open'), SLIDE_DURATION)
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
    if (!multiple || dragging || hovered || captionFocused || paused || reducedMotion || autoplay === 'off' || !inView) return
    let timer: number | undefined
    let playback = 0

    function schedule() {
      window.clearTimeout(timer)
      const session = ++playback
      if (document.hidden) return
      void prepare(order[(activeIndex + 1) % order.length])
      if (order.length > 2) void prepare(order[(activeIndex + 2) % order.length])
      if (coverOpen) timer = window.setTimeout(() => {
        void advance(1, true, () => session === playback && !document.hidden)
      }, SLIDE_DURATION)
    }

    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      playback++
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [activeIndex, advance, autoplay, captionFocused, coverOpen, dragging, hovered, inView, multiple, order, paused, prepare, reducedMotion])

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
    if (Math.abs(x) < SWIPE_DISTANCE || Math.abs(x) <= Math.abs(y) * 1.25) return
    browse(x < 0 ? 1 : -1, !reducedMotion)
  }

  function browse(direction: -1 | 1, animate: boolean) {
    setCover('open')
    setPaused(true)
    void advance(direction, animate)
  }

  return (
    <div
      ref={sceneRef}
      className="home-photo"
      data-cover={cover}
      role="group"
      aria-label="Featured destination photos"
      aria-describedby={multiple ? instructionsId : undefined}
      tabIndex={multiple ? 0 : undefined}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
      onPointerLeave={() => setHovered(false)}
      onFocus={(event) => {
        if (cover === 'intro') setCover('closed')
        if (event.target === event.currentTarget) setPaused(true)
      }}
      onKeyDown={(event) => {
        if (!multiple) return
        if (event.key === ' ' && event.target === event.currentTarget && !reducedMotion && autoplay === 'on') {
          event.preventDefault()
          if (!event.repeat) {
            if (coverOpen) setPaused((value) => !value)
            else setCover('open')
          }
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          if (event.target !== event.currentTarget) event.currentTarget.focus({ preventScroll: true })
          browse(event.key === 'ArrowLeft' ? -1 : 1, false)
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
          {isFlipping && previous ? (
            <div className="home-hero-book" style={{ '--hero-page-turn-duration': `${FLIP_DURATION_MS}ms` } as CSSProperties}>
              <div className="home-hero-book-half" data-half="left">
                <div className="home-hero-book-crop" data-crop="left">
                  <HeroPhotoLayer photo={active.direction === 1 ? previous : active.photo} />
                </div>
                <div
                  className="home-hero-book-shade"
                  data-shade="spine-left"
                  data-role={active.direction === 1 ? 'cover' : 'uncover'}
                />
              </div>

              <div className="home-hero-book-half" data-half="right">
                <div className="home-hero-book-crop" data-crop="right">
                  <HeroPhotoLayer photo={active.direction === 1 ? active.photo : previous} />
                </div>
                <div
                  className="home-hero-book-shade"
                  data-shade="spine-right"
                  data-role={active.direction === 1 ? 'uncover' : 'cover'}
                />
              </div>

              <div className="home-hero-book-spine" />

              <div
                key={flipId}
                className="home-hero-book-leaf"
                data-dir={active.direction === 1 ? 'forward' : 'backward'}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) {
                    setSettledFlipId((current) => (current < flipId ? flipId : current))
                  }
                }}
              >
                <div className="home-hero-book-face" data-face="front">
                  <div className="home-hero-book-crop" data-crop={active.direction === 1 ? 'right' : 'left'}>
                    <HeroPhotoLayer photo={previous} />
                  </div>
                  <div
                    className="home-hero-book-shade"
                    data-shade={active.direction === 1 ? 'paper-forward' : 'paper-backward'}
                    data-role="leaf-front"
                  />
                </div>
                <div className="home-hero-book-face" data-face="back">
                  <div className="home-hero-book-crop" data-crop={active.direction === 1 ? 'left' : 'right'}>
                    <HeroPhotoLayer photo={active.photo} />
                  </div>
                  <div
                    className="home-hero-book-shade"
                    data-shade={active.direction === 1 ? 'paper-backward' : 'paper-forward'}
                    data-role="leaf-back"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="home-hero-frame-photo">
              <HeroPhotoLayer photo={active.photo} priority={activeSlide.src === LEAD_PHOTO.src} />
            </div>
          )}
          <div className="home-hero-cover">
            <HeroPhotoLayer photo={LEAD_ACTIVE.photo} />
            <div className="home-hero-cover-content">
              <Image src="/icons/hidden-gems-pin.svg" alt="" width={49} height={58} loading="eager" className="home-hero-cover-mark" />
              <p className="home-hero-cover-title">HiddenGems <em>Nepal</em></p>
              <p className="home-hero-cover-line">Discover the Nepal That Everyone Misses.</p>
            </div>
          </div>
        </div>
      </div>

      <button type="button" className="home-cover-toggle" onClick={() => {
        navigation.current++
        setCover(coverOpen ? 'closed' : 'open')
      }}>
        {coverOpen ? <Book aria-hidden="true" size={16} /> : <BookOpen aria-hidden="true" size={16} />}
        {coverOpen ? 'View cover' : 'Open book'}
      </button>

      <div className="home-photo-footer" inert={!coverOpen}>
        <div
          className="home-photo-caption"
          aria-live={paused || captionFocused || reducedMotion || autoplay === 'off' ? 'polite' : 'off'}
          onFocus={() => setCaptionFocused(true)}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setCaptionFocused(false) }}
        >
          <MapPin aria-hidden="true" className="size-4 shrink-0" />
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
              <p className="font-semibold">{activeSlide.name}{activeSlide.district && `, ${activeSlide.district}`}</p>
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
          <button type="button" aria-label="Previous page" title="Previous page" onClick={() => browse(-1, !reducedMotion)}><ChevronLeft aria-hidden="true" size={19} /></button>
          {!reducedMotion && autoplay === 'on' && <button type="button" aria-label={paused ? 'Play page turns' : 'Pause page turns'} title={paused ? 'Play page turns' : 'Pause page turns'} onClick={() => setPaused((value) => !value)}>
            {paused ? <Play aria-hidden="true" size={16} /> : <Pause aria-hidden="true" size={16} />}
          </button>}
          <button type="button" aria-label="Next page" title="Next page" onClick={() => browse(1, !reducedMotion)}><ChevronRight aria-hidden="true" size={19} /></button>
        </div>}
      </div>
    </div>
  )
}
