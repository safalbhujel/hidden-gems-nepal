'use client';

import { useState } from 'react';
import { Star, Lock, Clock, Compass } from 'lucide-react';
import type { PlaceCardData, SortOption, Category, District } from '@/lib/types/places';
import { PlaceCard } from '@/components/places/PlaceCard';
import { PlaceMarquee } from '@/components/home/PlaceMarquee';

interface FeaturedGemsClientProps {
  recentPlaces: PlaceCardData[] | null;
  sortedTopRated: PlaceCardData[] | null;
  sortedMostHidden: PlaceCardData[] | null;
  currentUserId?: string | null;
  isAdmin?: boolean;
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
  sortedTopRated,
  sortedMostHidden,
  currentUserId,
  isAdmin = false,
  categories = [],
  districts = [],
}: FeaturedGemsClientProps) {
  const [activeSort, setActiveSort] = useState<SortOption>('newest');

  const places =
    activeSort === 'highest_rated'
      ? sortedTopRated
      : activeSort === 'most_hidden'
        ? sortedMostHidden
        : recentPlaces;

  function renderCard(place: PlaceCardData) {
    return (
      <PlaceCard
        key={place.id}
        place={place}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
        categories={categories}
        districts={districts}
      />
    );
  }

  const sortControls = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Sort featured places">
      {TABS.map((tab) => (
        <button
          key={tab.value}
          type="button"
          aria-pressed={activeSort === tab.value}
          onClick={() => setActiveSort(tab.value)}
          className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${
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

  if (places && activeSort === 'newest' && places.length > 1) {
    return (
      <PlaceMarquee sortControls={sortControls}>
        {places.map((place) => <li key={place.id}>{renderCard(place)}</li>)}
      </PlaceMarquee>
    );
  }

  return (
    <>
      <div className="my-5">{sortControls}</div>
      {!places || places.length === 0 ? (
        <div role="status" className="flex items-center gap-3 rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          <Compass aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <p>{places ? 'No places in this list yet.' : 'Featured places couldn’t load right now.'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
          {places.map(renderCard)}
        </div>
      )}
    </>
  );
}
