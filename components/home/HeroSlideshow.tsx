'use client'

import { useCallback, useEffect, useId, useRef, useState, type PointerEvent } from 'react'
import { usePrefersReducedMotion, useSitePreference } from '@/lib/site-preferences'
import Image, { getImageProps } from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, ChevronLeft, ChevronRight, MapPin, Pause, Play } from 'lucide-react'
import { AnimatePresence, motion, type Variants } from 'motion/react'
import { PerspectiveCard } from '@/components/ui/perspective-card'
import { HERO_DEMO_PHOTOS, PHOTO_LICENSES, shuffleHeroSlides, type HeroFrame, type HeroSlide } from '@/lib/utils/hero-photo'
import { canOptimizePlaceImage } from '@/lib/utils/media'

const SLIDE_DURATION = 3500
const INTRO_DURATION = 2350
const SWIPE_DISTANCE = 42
const REFRESH_INTERVAL = 60_000
const HERO_SIZES = '(max-width: 767px) 92vw, (max-width: 1406px) 51vw, 730px'
const [LEAD_PHOTO, ...DEMO_PHOTOS] = HERO_DEMO_PHOTOS
const PHOTO_OPTIONS = { fill: true, sizes: HERO_SIZES, quality: 90 } as const

type Direction = -1 | 0 | 1

interface PreparedPhoto {
  src: string
  unoptimized: boolean
}

interface Rotation {
  order: HeroFrame[]
  active: { frame: HeroFrame; photo: PreparedPhoto; direction: Direction }
}

const LEAD_ACTIVE = { frame: LEAD_PHOTO, photo: { src: LEAD_PHOTO.src, unoptimized: false }, direction: 0 } as const
const REST = 'perspective(1000px) translate3d(0%, 0, 0) rotateY(0deg) scale(1)'
const PHOTO_MOTION: Variants = {
  enter: (direction: Direction) => ({
    opacity: direction ? 0 : 1,
    transform: direction ? `perspective(1000px) translate3d(${direction * 7}%, 0, -32px) rotateY(${direction * 14}deg) scale(1.12)` : REST,
  }),
  visible: (direction: Direction) => ({
    opacity: 1,
    transform: REST,
    zIndex: 1,
    transition: { duration: direction ? 0.28 : 0, ease: [0.23, 1, 0.32, 1] },
  }),
  exit: (direction: Direction) => ({
    opacity: 0,
    transform: direction ? `perspective(1000px) translate3d(${direction * -4}%, 0, -20px) rotateY(${direction * -8}deg) scale(1.08)` : REST,
    zIndex: 0,
    transition: { duration: direction ? 0.3 : 0, ease: [0.23, 1, 0.32, 1] },
  }),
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
      slide.name === previous.name && slide.district === previous.district && slide.slug === previous.slug
  })) return rotation

  const active = retained.find(({ src }) => src === rotation.active.frame.src)
  return { order: retained, active: active ? { ...rotation.active, frame: active } : LEAD_ACTIVE }
}

export function HeroSlideshow({ slides }: { slides: HeroSlide[] }) {
  const [autoplay] = useSitePreference('photos')
  const instructionsId = useId()
  const sceneRef = useRef<HTMLDivElement>(null)
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null)
  const photoLoads = useRef(new Map<string, Promise<PreparedPhoto | undefined>>())
  const navigation = useRef(0)
  const lastRefresh = useRef(0)
  const [rotation, setRotation] = useState<Rotation>(() => ({ order: [LEAD_PHOTO, ...slides, ...DEMO_PHOTOS], active: LEAD_ACTIVE }))
  const [inView, setInView] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [captionFocused, setCaptionFocused] = useState(false)
  const [paused, setPaused] = useState(false)
  const reducedMotion = usePrefersReducedMotion()

  const { order, active } = rotation
  const activeSlide = active.frame
  const activeIndex = order.findIndex(({ src }) => src === activeSlide.src)
  const multiple = order.length > 1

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
          return {
            order: currentOrder.filter((slide) => !failed.has(slide.src) || slide.src === LEAD_PHOTO.src),
            active: { frame: currentFrame, photo, direction: animate ? direction : 0 },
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
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer.observe(scene)
    return () => observer.disconnect()
  }, [])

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
        const live = new Set([...HERO_DEMO_PHOTOS, ...latest].map(({ src }) => src))
        for (const src of photoLoads.current.keys()) {
          if (!live.has(src)) photoLoads.current.delete(src)
        }
        setRotation((current) => mergeSlides(current, latest))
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
  }, [inView])

  useEffect(() => {
    if (!multiple || dragging || captionFocused || paused || reducedMotion || autoplay === 'off' || !inView) return
    let timer: number | undefined
    let playback = 0

    function schedule() {
      window.clearTimeout(timer)
      const session = ++playback
      if (document.hidden) return
      void prepare(order[(activeIndex + 1) % order.length])
      timer = window.setTimeout(() => {
        void advance(1, true, () => session === playback && !document.hidden)
      }, activeSlide.src === LEAD_PHOTO.src ? INTRO_DURATION : SLIDE_DURATION)
    }

    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      playback++
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [activeIndex, activeSlide.src, advance, autoplay, captionFocused, dragging, inView, multiple, order, paused, prepare, reducedMotion])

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
    setPaused(true)
    void advance(direction, animate)
  }

  return (
    <div
      ref={sceneRef}
      className="home-photo"
      role="group"
      aria-label="Featured destination photos"
      aria-describedby={multiple ? instructionsId : undefined}
      tabIndex={multiple ? 0 : undefined}
      onKeyDown={(event) => {
        if (!multiple) return
        if (event.key === ' ' && event.target === event.currentTarget && !reducedMotion && autoplay === 'on') {
          event.preventDefault()
          if (!event.repeat) setPaused((value) => !value)
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          if (event.target !== event.currentTarget) event.currentTarget.focus({ preventScroll: true })
          browse(event.key === 'ArrowLeft' ? -1 : 1, false)
        }
      }}
    >
      {multiple && (
        <p id={instructionsId} className="sr-only">
          Swipe or drag left or right to browse photos. With a keyboard, use the arrow keys to browse.
          {!reducedMotion && autoplay === 'on' && (paused ? ' Press Space to resume autoplay.' : ' Press Space to pause autoplay.')}
        </p>
      )}
      <PerspectiveCard>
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
          <AnimatePresence initial={false} custom={reducedMotion ? 0 : active.direction}>
            <motion.div
              key={activeSlide.src}
              className="home-hero-frame-photo"
              custom={reducedMotion ? 0 : active.direction}
              variants={PHOTO_MOTION}
              initial="enter"
              animate="visible"
              exit="exit"
            >
              <Image
                {...PHOTO_OPTIONS}
                src={active.photo.src}
                alt=""
                unoptimized={active.photo.unoptimized}
                draggable={false}
                loading="eager"
                decoding="async"
                fetchPriority={activeSlide.src === LEAD_PHOTO.src ? 'high' : undefined}
                className="home-hero-image"
              />
            </motion.div>
          </AnimatePresence>
        </div>
      </PerspectiveCard>

      <div className="home-photo-footer">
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
              {activeSlide.district && <p className="home-photo-credit truncate">{activeSlide.district}</p>}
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
        {multiple && (
          <div className="home-photo-controls" role="group" aria-label="Featured photo controls">
            <button type="button" aria-label="Previous featured photo" onClick={(event) => browse(-1, event.detail > 0 && !reducedMotion)}>
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            {!reducedMotion && autoplay === 'on' && (
              <button type="button" aria-label={paused ? 'Play featured photos' : 'Pause featured photos'} onClick={() => setPaused((value) => !value)}>
                <span className="site-icon-switch" data-switched={!paused} aria-hidden="true">
                  <Play className="size-4" /><Pause className="size-4" />
                </span>
              </button>
            )}
            <button type="button" aria-label="Next featured photo" onClick={(event) => browse(1, event.detail > 0 && !reducedMotion)}>
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
