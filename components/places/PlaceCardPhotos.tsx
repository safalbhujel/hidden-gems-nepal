'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ImageOff, Pause, Play } from 'lucide-react';
import { canOptimizePlaceImage } from '@/lib/utils/media';

const ROTATION_DELAY = 5500;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

interface PlaceCardPhotosProps {
  photos: string[];
  placeName: string;
  href: string;
  prioritizeImage: boolean;
  pending: boolean;
}

export function PlaceCardPhotos({ photos, placeName, href, prioritizeImage, pending }: PlaceCardPhotosProps) {
  const trackId = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const directionRef = useRef(1);
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [paused, setPaused] = useState(true);
  const lastIndex = photos.length - 1;
  const multiple = lastIndex > 0;

  const showPhoto = useCallback((next: number) => {
    const track = trackRef.current;
    if (!track) return;
    const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    track.scrollTo({ left: next * track.clientWidth, behavior: reducedMotion ? 'instant' : 'smooth' });
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !multiple) return;
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.intersectionRatio >= 0.6);
    }, { threshold: 0.6 });
    observer.observe(track);
    return () => observer.disconnect();
  }, [multiple]);

  useEffect(() => {
    if (!multiple || !visible || hovered || paused) return;
    const preference = window.matchMedia(REDUCED_MOTION_QUERY);
    let timer: number | undefined;

    function schedule() {
      window.clearTimeout(timer);
      if (preference.matches || document.hidden) return;
      timer = window.setTimeout(() => {
        if (index >= lastIndex) directionRef.current = -1;
        if (index <= 0) directionRef.current = 1;
        showPhoto(index + directionRef.current);
      }, ROTATION_DELAY);
    }

    schedule();
    document.addEventListener('visibilitychange', schedule);
    preference.addEventListener('change', schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
      preference.removeEventListener('change', schedule);
    };
  }, [hovered, index, lastIndex, multiple, paused, showPhoto, visible]);

  function move(direction: -1 | 1) {
    setPaused(true);
    showPhoto(Math.min(lastIndex, Math.max(0, index + direction)));
  }

  return (
    <div
      className="gem-photos"
      role={multiple ? 'group' : undefined}
      aria-label={multiple ? `Photos of ${placeName}` : undefined}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={(event) => { if (!event.target.closest('[data-photo-autoplay]')) setPaused(true); }}
      onKeyDown={(event) => {
        if (!multiple || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }}
    >
      {photos.length > 0 ? (
        <div
          id={trackId}
          ref={trackRef}
          className="gem-photo-track"
          onPointerDown={() => setPaused(true)}
          onScroll={(event) => {
            const track = event.currentTarget;
            if (track.clientWidth > 0) setIndex(Math.max(0, Math.min(lastIndex, Math.round(track.scrollLeft / track.clientWidth))));
          }}
        >
          {photos.map((photo, photoIndex) => (
            <Link
              key={photo + '-' + photoIndex}
              href={href}
              prefetch={false}
              className="gem-photo-slide"
              tabIndex={photoIndex === index ? undefined : -1}
              aria-hidden={photoIndex !== index || undefined}
              aria-label={`View ${placeName}`}
            >
              <ImageOff aria-hidden="true" className="size-7 text-muted-foreground" />
              <Image
                src={photo}
                alt={photoIndex === index ? `${placeName}, photo ${photoIndex + 1}` : ''}
                fill
                unoptimized={!canOptimizePlaceImage(photo)}
                loading={prioritizeImage && photoIndex === 0 ? 'eager' : 'lazy'}
                fetchPriority={prioritizeImage && photoIndex === 0 ? 'high' : undefined}
                sizes="(max-width: 640px) 90vw, (max-width: 1024px) 48vw, 420px"
                className="gem-photo-image object-cover"
                onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
              />
            </Link>
          ))}
        </div>
      ) : (
        <Link href={href} className="gem-photo-slide" aria-label={`View ${placeName}`}>
          <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <ImageOff aria-hidden="true" className="size-4" /> No photos yet
          </span>
        </Link>
      )}

      {pending && <span className="gem-photo-status">In review</span>}

      {multiple && (
        <>
          <button
            type="button"
            data-photo-autoplay
            aria-controls={trackId}
            aria-label={paused ? 'Play photo slideshow' : 'Pause photo slideshow'}
            onClick={() => setPaused((value) => !value)}
            className="gem-photo-button absolute right-2 top-2 motion-reduce:hidden"
          >
            {paused ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
          </button>
          <div className="gem-photo-navigation" role="group" aria-label="Photo navigation">
            <button type="button" aria-controls={trackId} aria-label="Previous photo" disabled={index === 0} onClick={() => move(-1)} className="gem-photo-button">
              <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            <span aria-live={paused ? 'polite' : 'off'}>{index + 1} / {photos.length}</span>
            <button type="button" aria-controls={trackId} aria-label="Next photo" disabled={index >= lastIndex} onClick={() => move(1)} className="gem-photo-button">
              <ChevronRight aria-hidden="true" className="size-4" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
