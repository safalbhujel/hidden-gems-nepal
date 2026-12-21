'use client';

import { useState } from 'react';
import { Star, Lock, Clock, Compass } from 'lucide-react';
import type { PlaceCardData, SortOption, Category, District, PendingPlacePreview, VerificationFilter } from '@/lib/types/places';
import { PlaceCard } from '@/components/places/PlaceCard';
import { PendingPlaceCard, VerificationFilters } from '@/components/places/PlaceVerification';
import { useSitePreference } from '@/lib/site-preferences';

interface FeaturedGemsClientProps {
  recentPlaces: PlaceCardData[] | null;
  pendingPlaces: PendingPlacePreview[] | null;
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
  pendingPlaces,
  sortedTopRated,
  sortedMostHidden,
  currentUserId,
  categories = [],
  districts = [],
}: FeaturedGemsClientProps) {
  const [activeSort, setActiveSort] = useState<SortOption>('newest');
  const [defaultFilter] = useSitePreference('feed');
  const [selectedFilter, setSelectedFilter] = useState<VerificationFilter>();
  const filter = selectedFilter ?? defaultFilter;

  const places =
    activeSort === 'highest_rated'
      ? sortedTopRated?.filter((place) => place.review_count > 0) ?? null
      : activeSort === 'most_hidden'
        ? sortedMostHidden
        : recentPlaces;

  function renderCard(place: PlaceCardData) {
    return (
      <PlaceCard
        key={place.id}
        place={place}
        currentUserId={currentUserId}
        categories={categories}
        districts={districts}
      />
    );
  }

  const pendingCards = filter !== 'verified' ? (pendingPlaces ?? []).map((place) => <PendingPlaceCard key={place.id} place={place} />) : [];
  const verifiedCards = filter !== 'pending' ? (places ?? []).map(renderCard) : [];
  const cards = filter === 'all' && activeSort === 'newest'
    ? [...verifiedCards.slice(0, 2), ...pendingCards, ...verifiedCards.slice(2)]
    : [...verifiedCards, ...pendingCards];
  const failed = (filter !== 'pending' && places === null) || (filter !== 'verified' && pendingPlaces === null);

  const sortControls = filter !== 'pending' && (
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

  return (
    <>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3">
        <VerificationFilters value={filter} onChange={setSelectedFilter} />
        {sortControls}
      </div>
      {failed && <p role="status" className="mb-3 text-sm text-muted-foreground">Some places couldn’t load right now.</p>}
      {cards.length === 0 ? (
        <div role="status" className="flex items-center gap-3 rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          <Compass aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <p>{failed ? 'Try reloading the page.' : activeSort === 'highest_rated' && filter !== 'pending' ? 'No rated places yet.' : 'No places in this list yet.'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6 items-start">
          {cards}
        </div>
      )}
    </>
  );
}
