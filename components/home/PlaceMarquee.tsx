'use client'

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'

const MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const SCROLL_SPEED = 38

function subscribeToMotionPreference(callback: () => void) {
  const preference = window.matchMedia(MOTION_QUERY)
  preference.addEventListener('change', callback)
  return () => preference.removeEventListener('change', callback)
}

export function PlaceMarquee({ children, sortControls }: { children: ReactNode; sortControls: ReactNode }) {
  const carouselId = useId()
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLUListElement>(null)
  const directionRef = useRef(1)
  const endRef = useRef(0)
  const [inView, setInView] = useState(false)
  const [overflow, setOverflow] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [paused, setPaused] = useState(false)
  const reducedMotion = useSyncExternalStore(
    subscribeToMotionPreference,
    () => window.matchMedia(MOTION_QUERY).matches,
    () => true,
  )

  useEffect(() => {
    const viewport = viewportRef.current
    const track = trackRef.current
    if (!viewport || !track) return

    const visibilityObserver = new IntersectionObserver(([entry]) => {
      setInView(entry.isIntersecting)
    })
    visibilityObserver.observe(viewport)

    const resizeObserver = new ResizeObserver(() => {
      endRef.current = Math.max(0, viewport.scrollWidth - viewport.clientWidth)
      setOverflow(endRef.current > 1)
    })
    resizeObserver.observe(viewport)
    resizeObserver.observe(track)

    return () => {
      visibilityObserver.disconnect()
      resizeObserver.disconnect()
    }
  }, [])

  useEffect(() => {
    const scroller = viewportRef.current
    if (!scroller || paused || hovered || reducedMotion || !inView || !overflow) return
    const viewport = scroller

    let frame = 0
    let lastTime: number | undefined
    let position = viewport.scrollLeft

    function advance(time: number) {
      const end = endRef.current
      if (position >= end) directionRef.current = -1
      if (position <= 0) directionRef.current = 1

      const direction = directionRef.current
      const distance = direction === 1 ? end - position : position
      const speed = SCROLL_SPEED * (0.25 + 0.75 * Math.min(1, Math.max(0, distance) / 36))
      const elapsed = Math.min(0.05, (time - (lastTime ?? time)) / 1000)
      position = Math.min(end, Math.max(0, position + direction * speed * elapsed))
      viewport.scrollLeft = position
      lastTime = time
      frame = window.requestAnimationFrame(advance)
    }

    function syncVisibility() {
      window.cancelAnimationFrame(frame)
      if (document.hidden) return
      lastTime = undefined
      frame = window.requestAnimationFrame(advance)
    }

    syncVisibility()
    document.addEventListener('visibilitychange', syncVisibility)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', syncVisibility)
    }
  }, [hovered, inView, overflow, paused, reducedMotion])

  function move(direction: -1 | 1) {
    const viewport = viewportRef.current
    const track = trackRef.current
    if (!viewport || !track) return
    const firstCard = track.firstElementChild
    if (!(firstCard instanceof HTMLElement)) return

    setPaused(true)
    // Card offsets include the track's leading padding. Start the first card at scroll zero.
    const start = firstCard.offsetLeft
    const positions = Array.from(track.children).flatMap((card) => (
      card instanceof HTMLElement ? [card.offsetLeft - start] : []
    ))
    const current = viewport.scrollLeft
    const target = direction === 1
      ? positions.find((left) => left > current + 2) ?? endRef.current
      : positions.findLast((left) => left < current - 2) ?? 0
    viewport.scrollTo({ left: target, behavior: reducedMotion ? 'instant' : 'smooth' })
  }

  return (
    <div>
      <div className="home-marquee-toolbar">
        {sortControls}
        <div className="home-marquee-controls" hidden={!overflow} role="group" aria-label="Recent places controls">
          {!reducedMotion && (
            <Button
              type="button"
              variant="outline"
              aria-controls={carouselId}
              className="h-11 px-3"
              onClick={() => setPaused((value) => !value)}
            >
              {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              {paused ? 'Play auto-scroll' : 'Pause auto-scroll'}
            </Button>
          )}
          <Button type="button" variant="outline" size="icon-lg" className="size-11" onClick={() => move(-1)} aria-controls={carouselId} aria-label="Previous place">
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" size="icon-lg" className="size-11" onClick={() => move(1)} aria-controls={carouselId} aria-label="Next place">
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div
        id={carouselId}
        ref={viewportRef}
        className="home-marquee-viewport"
        role="region"
        aria-label="Recently added places"
        tabIndex={overflow ? 0 : undefined}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
        onPointerLeave={() => setHovered(false)}
        onPointerDown={() => setPaused(true)}
        onFocusCapture={() => setPaused(true)}
        onWheel={(event) => { if (event.deltaX !== 0) setPaused(true) }}
      >
        <ul ref={trackRef} className="home-marquee-track">{children}</ul>
      </div>
    </div>
  )
}
