'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { LayoutGrid, Map as MapIcon } from 'lucide-react';
import type { PlaceCardData, PlaceMapPin, Category, District, PendingPlacePreview } from '@/lib/types/places';
import { PlaceCard } from '@/components/places/PlaceCard';
import { PendingPlaceCard } from '@/components/places/PlaceVerification';

const MAP_SIZE = 'h-[min(70dvh,42rem)] min-h-100 w-full';
const ExploreMap = dynamic(() => import('@/components/maps/ExploreMap').then((mod) => mod.ExploreMap), {
  ssr: false,
  loading: () => (
    <div className={`${MAP_SIZE} grid place-items-center rounded-xl border bg-muted/40 text-sm text-muted-foreground`} role="status">
      Loading interactive map…
    </div>
  ),
});

interface ExploreViewSwitcherProps {
  places: PlaceCardData[];
  pending: PendingPlacePreview[];
  mapPins: PlaceMapPin[];
  mapboxToken?: string;
  currentUserId?: string | null;
  categories?: Category[];
  districts?: District[];
  viewMode: 'grid' | 'map';
  gridHref: string;
  mapHref: string;
  clearHref?: string;
  initialSelectedSlug?: string;
  failed?: boolean;
  partialFailure?: boolean;
}

export function ExploreViewSwitcher({
  places,
  pending,
  mapPins,
  mapboxToken,
  currentUserId,
  categories = [],
  districts = [],
  viewMode,
  gridHref,
  mapHref,
  clearHref,
  initialSelectedSlug,
  failed = false,
  partialFailure = false,
}: ExploreViewSwitcherProps) {
  const count = viewMode === 'map' ? mapPins.length : places.length + pending.length;

  return (
    <div className="space-y-6">
      {/* ── View Toggle Bar ────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p role="status" className="text-sm font-medium text-muted-foreground">
          {failed ? 'Places unavailable' : <>Showing <span className="font-bold text-foreground">{count}</span> {viewMode === 'map' ? 'verified ' : ''}{count === 1 ? 'place' : 'places'}</>}
        </p>

        <nav aria-label="Explore view" className="flex items-center rounded-xl border border-border bg-muted/40 p-1 self-start sm:self-auto">
          <Link
            href={gridHref}
            scroll={false}
            prefetch={false}
            aria-current={viewMode === 'grid' ? 'page' : undefined}
            className={`flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${viewMode === 'grid'
              ? 'bg-background text-foreground'
              : 'text-muted-foreground hover:text-foreground'
              }`}
          >
            <LayoutGrid aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Grid</span>
          </Link>

          <Link
            href={mapHref}
            scroll={false}
            prefetch={false}
            aria-current={viewMode === 'map' ? 'page' : undefined}
            className={`flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold transition-colors ${viewMode === 'map'
              ? 'bg-background text-foreground'
              : 'text-muted-foreground hover:text-foreground'
              }`}
          >
            <MapIcon aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
            <span>Interactive Map</span>
          </Link>
        </nav>
      </div>

      {/* ── View Content ───────────────────────────────────────────────────── */}
      {(failed || partialFailure) && (
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground" role="status">
          {failed ? 'Places couldn’t load right now.' : 'Some places couldn’t load right now.'}{' '}
          <button type="button" className="font-semibold text-primary underline underline-offset-4" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      )}
      {viewMode === 'grid' ? !failed && (
        count === 0 && partialFailure ? null : count === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card px-4 py-12 text-center sm:py-16">
            <MapIcon aria-hidden="true" className="mb-4 size-7 text-primary-ink" />
            <h2 className="text-lg font-bold">No places found</h2>
            <p className="text-sm text-muted-foreground max-w-sm mt-1">
              {clearHref ? 'Try another search term or remove your filters.' : 'Browse the map to see where places are shared.'}
            </p>
            <Link href={clearHref ?? mapHref} scroll={false} className="trail-text-link mt-2">
              {clearHref ? 'Clear filters' : 'Open the map'}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
            {places.map((place, index) => (
              <PlaceCard
                key={place.slug}
                place={place}
                prioritizeImage={index === 0}
                currentUserId={currentUserId}
                categories={categories}
                districts={districts}
              />
            ))}
            {pending.map((place) => <PendingPlaceCard key={place.id} place={place} />)}
          </div>
        )
      ) : (
        <div className="relative">
          <ExploreMap
            mapboxToken={mapboxToken}
            places={mapPins}
            className={MAP_SIZE}
            initialSelectedSlug={initialSelectedSlug}
          />
        </div>
      )}
    </div>
  );
}
