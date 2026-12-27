'use client';

import { useRef, useState, type PointerEvent } from 'react';
import Link from 'next/link';
import { Star, Lock, Clock, Compass, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PlaceCardData, SortOption, Category, District, VerificationFilter } from '@/lib/types/places';
import { PlaceCard } from '@/components/places/PlaceCard';
import { VerificationFilters } from '@/components/places/PlaceVerification';
import styles from './featured-gems.module.css';

interface FeaturedGemsClientProps {
  recentPlaces: PlaceCardData[] | null;
  mixedRecentPlaces: PlaceCardData[] | null;
  feedPage: number;
  hasNextPage: boolean;
  pendingPlaces: PlaceCardData[] | null;
  sortedTopRated: PlaceCardData[] | null;
  sortedMostHidden: PlaceCardData[] | null;
  currentUserId?: string | null;
  categories?: Category[];
  districts?: District[];
}

const TABS: { value: SortOption; label: string; icon: React.ReactNode }[] = [
  { value: 'newest', label: 'Just Added', icon: <Clock className="h-4 w-4" strokeWidth={1.75} /> },
  { value: 'highest_rated', label: 'Top Rated', icon: <Star className="h-4 w-4" strokeWidth={1.75} /> },
  { value: 'most_hidden', label: 'Most Hidden', icon: <Lock className="h-4 w-4" strokeWidth={1.75} /> },
];

export function FeaturedGemsClient({
  recentPlaces,
  mixedRecentPlaces,
  feedPage,
  hasNextPage,
  pendingPlaces,
  sortedTopRated,
  sortedMostHidden,
  currentUserId,
  categories = [],
  districts = [],
}: FeaturedGemsClientProps) {
  const [activeSort, setActiveSort] = useState<SortOption>('newest');
  const [filter, setFilter] = useState<VerificationFilter>('all');
  const hoveredPhoto = useRef<HTMLImageElement | null>(null);

  const places =
    activeSort === 'highest_rated'
      ? sortedTopRated?.filter((place) => place.review_count > 0) ?? null
      : activeSort === 'most_hidden'
        ? sortedMostHidden
        : recentPlaces;

  function renderCard(place: PlaceCardData) {
    return (
      <div key={place.id} className={styles.step}>
        <PlaceCard
          place={place}
          currentUserId={currentUserId}
          categories={categories}
          districts={districts}
        />
      </div>
    );
  }

  function resetPhoto() {
    hoveredPhoto.current?.style.removeProperty('--photo-pan-x');
    hoveredPhoto.current?.style.removeProperty('--photo-pan-y');
    hoveredPhoto.current = null;
  }

  function movePhoto(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) return;

    const slide = event.target.closest('.gem-photo-slide');
    const photo = slide?.querySelector('img') ?? null;
    if (photo !== hoveredPhoto.current) {
      resetPhoto();
      hoveredPhoto.current = photo;
    }
    if (!slide || !photo) return;

    const { left, top, width, height } = slide.getBoundingClientRect();
    const x = (event.clientX - left) / width - 0.5;
    const y = (event.clientY - top) / height - 0.5;
    photo.style.setProperty('--photo-pan-x', `${x * 4}%`);
    photo.style.setProperty('--photo-pan-y', `${y * 4}%`);
  }

  const mixedFeed = filter === 'all' && activeSort === 'newest';
  const pending = filter !== 'verified' ? pendingPlaces ?? [] : [];
  const verified = filter !== 'pending' ? places ?? [] : [];
  const cards = mixedFeed && mixedRecentPlaces !== null ? mixedRecentPlaces : [...verified, ...pending];
  const failed = mixedFeed ? mixedRecentPlaces === null : (filter !== 'pending' && places === null) || (filter !== 'verified' && pendingPlaces === null);

  const sortControls = filter !== 'pending' && (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sort featured places">
      {TABS.map((tab) => (
        <button
          key={tab.value}
          type="button"
          aria-pressed={activeSort === tab.value}
          onClick={() => setActiveSort(tab.value)}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors duration-120 ${
            activeSort === tab.value
              ? 'bg-primary text-primary-foreground border-primary'
              : 'bg-background text-muted-foreground border-border hover:border-primary hover:text-primary-ink'
          }`}
        >
          {tab.icon}
          {tab.label}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3">
        <VerificationFilters value={filter} onChange={setFilter} />
        {sortControls}
      </div>
      {failed && <p role="status" className="mb-3 text-sm text-muted-foreground">Some places couldn’t load right now.</p>}
      {cards.length === 0 ? (
        <div role="status" className="flex items-center gap-3 rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          <Compass aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <p>{failed ? 'Try reloading the page.' : activeSort === 'highest_rated' && filter !== 'pending' ? 'No rated places yet.' : 'No places in this list yet.'}</p>
        </div>
      ) : (
        <div
          className={`gem-card-grid ${styles.ladder}`}
          onPointerMove={movePhoto}
          onPointerLeave={resetPhoto}
          onPointerCancel={resetPhoto}
        >
          {cards.map(renderCard)}
        </div>
      )}
      {mixedFeed && (feedPage > 1 || hasNextPage) && (
        <nav aria-label="Homepage feed pages" className="mt-6 flex flex-wrap justify-between gap-3">
          {feedPage > 1 ? <Link href={`/?feedPage=${feedPage - 1}#community-feed`} className="trail-text-link"><ChevronLeft aria-hidden="true" className="size-4" /> Newer places</Link> : <span />}
          {hasNextPage && <Link href={`/?feedPage=${feedPage + 1}#community-feed`} className="trail-text-link">More places <ChevronRight aria-hidden="true" className="size-4" /></Link>}
        </nav>
      )}
    </>
  );
}
