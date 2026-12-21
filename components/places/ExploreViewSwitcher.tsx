'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { LayoutGrid, Map as MapIcon, Clock } from 'lucide-react';
import type { PlaceCardData, PlaceMapPin, Category, District } from '@/lib/types/places';
import { PlaceCard } from '@/components/places/PlaceCard';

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
  mapPins: PlaceMapPin[];
  currentUserId?: string | null;
  isAdmin?: boolean;
  categories?: Category[];
  districts?: District[];
  viewMode: 'grid' | 'map';
  gridHref: string;
  mapHref: string;
  clearHref?: string;
  initialSelectedSlug?: string;
  failed?: boolean;
}

export function ExploreViewSwitcher({
  places,
  mapPins,
  currentUserId,
  isAdmin = false,
  categories = [],
  districts = [],
  viewMode,
  gridHref,
  mapHref,
  clearHref,
  initialSelectedSlug,
  failed = false,
}: ExploreViewSwitcherProps) {
  const results = viewMode === 'map' ? mapPins : places;
  const pendingCount = results.filter((place) => place.status === 'PENDING').length;

  return (
    <div className="space-y-6">
      {/* ── View Toggle Bar ────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <p role="status" className="text-sm text-muted-foreground font-medium">
            {failed ? 'Places unavailable' : <>Showing <span className="font-bold text-foreground">{results.length}</span> {results.length === 1 ? 'quiet spot' : 'quiet spots'}</>}
          </p>
          {pendingCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              <Clock className="h-3 w-3 text-amber-500" />
              <span>{pendingCount} in community review</span>
            </span>
          )}
        </div>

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
      {failed ? (
        <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground" role="status">
          Places couldn’t load right now.{' '}
          <button type="button" className="font-semibold text-primary underline underline-offset-4" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        places.length === 0 ? (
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
                isAdmin={isAdmin}
                categories={categories}
                districts={districts}
              />
            ))}
          </div>
        )
      ) : (
        <div className="relative">
          <ExploreMap
            places={mapPins}
            className={MAP_SIZE}
            initialSelectedSlug={initialSelectedSlug}
          />
        </div>
      )}
    </div>
  );
}
