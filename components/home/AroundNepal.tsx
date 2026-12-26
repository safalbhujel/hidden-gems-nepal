'use client'

import {
  useEffect, useId, useRef, useState, useSyncExternalStore, type PointerEvent,
} from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, ImageOff, MapPin, X } from 'lucide-react'
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react'
import { SaveBookmarkButton } from '@/components/places/PlaceActionButtons'
import { VerificationBadge } from '@/components/places/PlaceVerification'
import { usePrefersReducedMotion, useSitePreference } from '@/lib/site-preferences'
import type { AroundNepalPlace } from '@/lib/types/places'
import { getOrbitOffset, getOrbitPose, getOrbitWindow, wrapIndex } from '@/lib/utils/discovery-orbit'
import { canOptimizePlaceImage } from '@/lib/utils/media'
import styles from './around-nepal.module.css'

const MOBILE_QUERY = '(width < 48rem)'
const ORBIT_STEP_MS = 4400

function subscribeToMobile(callback: () => void) {
  const query = window.matchMedia(MOBILE_QUERY)
  query.addEventListener('change', callback)
  return () => query.removeEventListener('change', callback)
}

function subscribeToVisibility(callback: () => void) {
  document.addEventListener('visibilitychange', callback)
  return () => document.removeEventListener('visibilitychange', callback)
}

function SectionHeading() {
  return (
    <header className={styles.heading}>
      <h2 id="around-nepal-heading">Around Nepal</h2>
      <p>Places photographed and shared by the community.</p>
    </header>
  )
}

export function AroundNepalFallback() {
  return (
    <section id="around-nepal" className={styles.section} aria-labelledby="around-nepal-heading" aria-busy="true">
      <div className="site-shell">
        <SectionHeading />
        <div className={styles.status}><p role="status">Loading community photographs…</p></div>
      </div>
    </section>
  )
}

export function AroundNepal({ places, userId }: { places: AroundNepalPlace[] | null; userId: string | null }) {
  return (
    <section id="around-nepal" className={styles.section} aria-labelledby="around-nepal-heading">
      <div className="site-shell">
        <SectionHeading />
        {places?.length ? (
          <DiscoveryGallery places={places} userId={userId} />
        ) : (
          <div className={styles.status}>
            <p>{places ? 'No community places have been published yet.' : 'The community gallery could not load.'}</p>
            <Link href={places ? '/submit' : '/explore'} className={styles.textAction}>
              {places ? 'Share a place' : 'Browse places'} <ArrowRight aria-hidden="true" size={16} />
            </Link>
          </div>
        )}
      </div>
    </section>
  )
}

type DragStart = { pointerId: number; x: number; y: number; time: number; phase: number; step: number; active: boolean }

function DiscoveryGallery({ places, userId }: { places: AroundNepalPlace[]; userId: string | null }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const previewHeading = useRef<HTMLHeadingElement>(null)
  const drag = useRef<DragStart | null>(null)
  const mousePosition = useRef<{ x: number; y: number; step: number; card: Element | null } | null>(null)
  const suppressClick = useRef(false)
  const animation = useRef<{ stop: () => void } | null>(null)
  const target = useRef<number | null>(null)
  const centerRef = useRef(0)
  const direction = useRef(1)
  const phase = useMotionValue(0)
  const count = places.length
  const stageId = useId()
  const previewId = useId()

  const mobile = useSyncExternalStore(subscribeToMobile, () => window.matchMedia(MOBILE_QUERY).matches, () => false)
  const pageVisible = useSyncExternalStore(subscribeToVisibility, () => !document.hidden, () => true)
  const reduced = usePrefersReducedMotion()
  const [photoMotion] = useSitePreference('photos')
  const inView = useInView(stageRef, { amount: 0.25 })
  const entered = useInView(stageRef, { once: true, amount: 0.15 })

  const [center, setCenter] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [hovered, setHovered] = useState(false)
  const [keyboardFocused, setKeyboardFocused] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [aligning, setAligning] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [bookmarks, setBookmarks] = useState<Record<string, boolean>>({})

  const slider = mobile || reduced
  const bounded = slider && count < 3
  const previewOpen = selected !== null
  const autoplay = !slider && count > 1 && photoMotion === 'on' && inView && pageVisible && !hovered &&
    !keyboardFocused && !previewOpen && !dragging && !aligning
  const current = places[wrapIndex(center, count)]
  const currentIndex = wrapIndex(center, count)
  const preview = selected === null ? null : places[wrapIndex(selected, count)]

  useMotionValueEvent(phase, 'change', (value) => {
    const next = Math.round(value)
    if (next === centerRef.current) return
    centerRef.current = next
    setCenter(next)
  })

  useEffect(() => {
    if (!autoplay) return
    let frame: number
    let previous: number | undefined
    function advance(now: number) {
      if (previous !== undefined) {
        phase.set(phase.get() + direction.current * Math.min(now - previous, 50) / ORBIT_STEP_MS)
      }
      previous = now
      frame = requestAnimationFrame(advance)
    }
    frame = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(frame)
  }, [autoplay, phase])

  useEffect(() => () => animation.current?.stop(), [])

  useEffect(() => {
    if (slider && target.current === null && !drag.current) phase.set(Math.round(phase.get()))
  }, [phase, slider])

  useEffect(() => {
    if (!previewOpen) return
    const heading = previewHeading.current
    heading?.focus({ preventScroll: true })
    if (heading && heading.getBoundingClientRect().bottom > window.innerHeight - (mobile ? 74 : 0)) {
      heading.scrollIntoView({ block: 'nearest' })
    }
  }, [previewOpen, mobile])

  function alignTo(index: number, immediate: boolean) {
    animation.current?.stop()
    if (immediate || reduced) {
      target.current = null
      phase.set(index)
      setAligning(false)
      return
    }

    target.current = index
    setAligning(true)
    animation.current = animate(phase, index, {
      // The card crosses the atlas to the foreground, or settles after a drag.
      type: 'spring',
      duration: 0.44,
      bounce: 0.08,
      onComplete: () => {
        target.current = null
        setAligning(false)
      },
    })
  }

  function move(step: number, immediate = false) {
    direction.current = step
    const origin = target.current ?? centerRef.current
    const localIndex = wrapIndex(origin, count)
    const next = bounded ? origin - localIndex + Math.max(0, Math.min(count - 1, localIndex + step)) : origin + step
    if (previewOpen) setSelected(next)
    alignTo(next, immediate)
    setAnnouncement(`${places[wrapIndex(next, count)].name}, ${wrapIndex(next, count) + 1} of ${count}`)
  }

  function openPreview(index: number, immediate: boolean) {
    const value = phase.get()
    const position = Math.round(value + getOrbitOffset(index, value, count, slider))
    setSelected(position)
    alignTo(position, immediate)
  }

  function closePreview() {
    setSelected(null)
    stageRef.current?.querySelector<HTMLButtonElement>('[data-current="true"]')?.focus({ preventScroll: true })
  }

  function enterStage(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return
    mousePosition.current = {
      x: event.clientX,
      y: event.clientY,
      step: Math.max(150, event.currentTarget.clientWidth * 0.33),
      card: null,
    }
    setHovered(true)
  }

  function updatePointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || mobile) {
      updateDrag(event)
      return
    }

    const previous = mousePosition.current
    if (!previous) return
    const dx = event.clientX - previous.x
    const dy = event.clientY - previous.y
    const card = event.target instanceof Element ? event.target.closest('button') : null
    const enteredCard = card !== null && card !== previous.card
    previous.x = event.clientX
    previous.y = event.clientY
    previous.card = card

    // Leave a newly hovered card under the cursor so it can be clicked immediately.
    if (slider || count < 2 || previewOpen || keyboardFocused || aligning || event.buttons ||
      enteredCard || dx === 0 || Math.abs(dx) < Math.abs(dy)) return

    direction.current = dx > 0 ? -1 : 1
    phase.set(phase.get() - dx / previous.step)
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return
    suppressClick.current = false
    if (!mobile || count < 2) return
    drag.current = {
      pointerId: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
      phase: phase.get(), step: event.currentTarget.clientWidth * 0.65, active: false,
    }
  }

  function updateDrag(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!start || event.pointerId !== start.pointerId) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (!start.active) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        drag.current = null
        return
      }
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return
      animation.current?.stop()
      target.current = null
      start.active = true
      start.phase = phase.get()
      suppressClick.current = true
      event.currentTarget.setPointerCapture(event.pointerId)
      setDragging(true)
    }
    if (reduced) return
    const delta = Math.max(-1, Math.min(1, -dx / start.step))
    const index = start.phase + delta
    const startIndex = Math.round(start.phase)
    const lapStart = startIndex - wrapIndex(startIndex, count)
    phase.set(bounded ? Math.max(lapStart, Math.min(lapStart + count - 1, index)) : index)
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const start = drag.current
    if (!start || event.pointerId !== start.pointerId) return
    drag.current = null
    if (!start.active) return
    setDragging(false)
    const dx = event.clientX - start.x
    const velocity = Math.abs(dx) / Math.max(1, event.timeStamp - start.time)
    const crossed = !cancelled && (Math.abs(dx) > 55 || (Math.abs(dx) > 20 && velocity > 0.32))
    const startIndex = Math.round(start.phase)
    const lapStart = startIndex - wrapIndex(startIndex, count)
    const next = startIndex + (crossed ? -Math.sign(dx) : 0)
    const snap = bounded ? Math.max(lapStart, Math.min(lapStart + count - 1, next)) : next
    if (previewOpen) setSelected(snap)
    alignTo(snap, reduced)
    if (crossed) setAnnouncement(`${places[wrapIndex(snap, count)].name}, ${wrapIndex(snap, count) + 1} of ${count}`)
  }

  return (
    <div className={styles.gallery} onKeyDown={(event) => {
      if (event.key === 'Escape' && previewOpen) {
        event.stopPropagation()
        closePreview()
      }
    }} onFocusCapture={(event) => setKeyboardFocused(event.target.matches(':focus-visible'))}
    onBlurCapture={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardFocused(false)
    }}>
      <div
        ref={stageRef}
        id={stageId}
        className={styles.stage}
        data-entered={entered}
        data-slider={slider}
        data-single={count === 1}
        data-dragging={dragging}
        role="group"
        aria-label="Destination photographs"
        onPointerEnter={enterStage}
        onPointerLeave={(event) => {
          if (event.pointerType !== 'mouse') return
          mousePosition.current = null
          setHovered(false)
        }}
        onPointerDown={startDrag}
        onPointerMove={updatePointer}
        onPointerUp={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, true)}
        onLostPointerCapture={(event) => {
          // Touch starts with implicit capture on the photograph, then transfers to the stage.
          if (event.target === event.currentTarget) finishDrag(event, true)
        }}
        onKeyDown={(event) => {
          if (count < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
          event.preventDefault()
          move(event.key === 'ArrowLeft' ? -1 : 1, true)
          requestAnimationFrame(() => {
            stageRef.current?.querySelector<HTMLButtonElement>('[data-current="true"]')?.focus({ preventScroll: true })
          })
        }}
        tabIndex={-1}
        onClickCapture={(event) => {
          if (!suppressClick.current || event.detail === 0) return
          suppressClick.current = false
          event.preventDefault()
          event.stopPropagation()
        }}
      >
        <div className={styles.ellipses} aria-hidden="true"><span /><span /><span /></div>
        {getOrbitWindow(center, count, slider).map((index) => {
          const place = places[wrapIndex(index, count)]
          return (
            <OrbitCard key={`${index}:${place.id}`} place={place} index={index} phase={phase} count={count}
              slider={slider} reduced={reduced} current={current.id === place.id} previewId={previewId}
              selected={preview?.id === place.id} receding={preview !== null && preview.id !== place.id}
              onSelect={(immediate) => openPreview(index, immediate)} />
          )
        })}
      </div>

      <div className={styles.side}>
        <div className={styles.controls} role="group" aria-label="Gallery controls">
          {count > 1 && (
            <>
              <button type="button" aria-label="Previous place" aria-controls={stageId} className={styles.iconButton}
                disabled={bounded && currentIndex === 0} onClick={(event) => move(-1, event.detail === 0)}><ArrowLeft aria-hidden="true" size={19} /></button>
              <button type="button" aria-label="Next place" aria-controls={stageId} className={styles.iconButton}
                disabled={bounded && currentIndex === count - 1} onClick={(event) => move(1, event.detail === 0)}><ArrowRight aria-hidden="true" size={19} /></button>
            </>
          )}
          <span className={styles.position}>{currentIndex + 1} / {count}</span>
          <p className="sr-only" role="status">{announcement}</p>
        </div>
        {preview ? (
          <article id={previewId} className={styles.preview} aria-labelledby={`${previewId}-title`}>
            <div className={styles.previewTop}>
              <div>
                <p className={styles.district}>{[preview.districts?.name, preview.categories?.name].filter(Boolean).join(' · ')}</p>
                <h3 id={`${previewId}-title`} ref={previewHeading} tabIndex={-1}>{preview.name}</h3>
              </div>
              <button type="button" aria-label="Close place preview" className={styles.iconButton} onClick={closePreview}><X aria-hidden="true" size={19} /></button>
            </div>
            <div className={styles.previewPhoto}><PlacePhoto key={preview.id} place={preview} preview /></div>
            <div className={styles.facts}>
              <VerificationBadge pending={preview.status === 'PENDING'} />
              <span>Hidden Score <strong>{preview.hidden_score}</strong></span>
            </div>
            {preview.description && <p className={styles.description}>{preview.description}</p>}
            {preview.budget && <p className={styles.budget}>Estimated cost <strong>{preview.budget}</strong></p>}
            <div className={styles.actions}>
              <Link href={`/places/${preview.slug}`} prefetch={false} className={styles.primaryAction}>
                View full details <ArrowRight aria-hidden="true" size={16} />
              </Link>
              <div className={styles.secondaryActions}>
                {preview.status === 'APPROVED' && (
                  <SaveBookmarkButton key={preview.id} placeId={preview.id} placeName={preview.name} placeSlug={preview.slug}
                    initialSaved={bookmarks[preview.id] ?? preview.is_saved} userId={userId} size="sm"
                    onChange={(saved) => setBookmarks((previous) => ({ ...previous, [preview.id]: saved }))} />
                )}
                {preview.latitude !== null && preview.longitude !== null && (
                  <Link href={`/explore?view=map&place=${encodeURIComponent(preview.slug)}#explore-results`}
                    prefetch={false} className={styles.textAction}><MapPin aria-hidden="true" size={16} /> View on map</Link>
                )}
              </div>
            </div>
          </article>
        ) : (
          <div className={styles.cover}>
            {current.districts?.name && <p className={styles.district}>{current.districts.name}</p>}
            <h3>{current.name}</h3>
            <button type="button" className={styles.textAction} onClick={(event) => openPreview(center, event.detail === 0)}>
              Preview place <ArrowRight aria-hidden="true" size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function OrbitCard({ place, index, phase, count, slider, reduced, selected, receding, current, previewId, onSelect }: {
  place: AroundNepalPlace
  index: number
  phase: MotionValue<number>
  count: number
  slider: boolean
  reduced: boolean
  selected: boolean
  receding: boolean
  current: boolean
  previewId: string
  onSelect: (immediate: boolean) => void
}) {
  const pose = useTransform(() => getOrbitPose(getOrbitOffset(index, phase.get(), count, slider), count, slider, reduced))
  const transform = useTransform(() => pose.get().transform)
  const opacity = useTransform(() => pose.get().opacity)
  const zIndex = useTransform(() => pose.get().zIndex)
  const pointerEvents = useTransform(() => pose.get().opacity > 0.16 ? 'auto' : 'none')

  return (
    <motion.div className={styles.orbitCard} style={{ transform, opacity, zIndex }}>
      <motion.button type="button" className={styles.cardButton} style={{ pointerEvents }} tabIndex={current ? 0 : -1}
        data-current={current} data-receding={receding} aria-expanded={selected}
        aria-controls={selected ? previewId : undefined} aria-label={`Preview ${place.name}`}
        onClick={(event) => onSelect(event.detail === 0)}>
        <PlacePhoto place={place} />
        <span className={styles.cardLabel}>{place.name}</span>
      </motion.button>
    </motion.div>
  )
}

function PlacePhoto({ place, preview = false }: { place: AroundNepalPlace; preview?: boolean }) {
  const source = place.cover_image_url
  const [failed, setFailed] = useState(false)
  const [useOriginal, setUseOriginal] = useState(false)
  const optimize = source && canOptimizePlaceImage(source) && !useOriginal

  if (!source || failed) {
    return <span className={styles.photoFallback}><ImageOff aria-hidden="true" size={20} /> Photo unavailable</span>
  }

  return (
    <Image key={useOriginal ? 'original' : 'optimized'} src={source}
      alt={[place.name, place.districts?.name].filter(Boolean).join(', ')}
      fill unoptimized={!optimize} loading="lazy" decoding="async" draggable={false}
      sizes={preview ? '(max-width: 767px) 92vw, 320px' : '(max-width: 767px) 68vw, 225px'}
      className={styles.photo} onError={() => optimize ? setUseOriginal(true) : setFailed(true)} />
  )
}
