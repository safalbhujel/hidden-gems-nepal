'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Star,
  Lock,
  Pencil,
  MessageCircle,
  ChevronDown,
  ArrowUpRight,
  Map as MapIcon,
  Calendar,
  Wallet,
  Compass,
} from 'lucide-react';
import { CategoryIcon } from '@/components/icons/CategoryIcon';
import type { PlaceCardData, Category, District } from '@/lib/types/places';
import { cn } from '@/lib/utils';
import { EditPlaceModal } from '@/components/places/EditPlaceModal';
import { PlaceCardPhotos } from '@/components/places/PlaceCardPhotos';
import { formatVisitSeason } from '@/lib/constants/visit-seasons';
import {
  HeartReactButton,
  SaveBookmarkButton,
} from '@/components/places/PlaceActionButtons';
import { GoogleMapsIcon } from '@/components/places/GoogleMapsIcon';
import { PlaceReviewsSection } from '@/components/places/PlaceReviewsSection';
import { buildGoogleMapsDirectionsUrl } from '@/lib/utils/geo';

interface PlaceCardProps {
  place: PlaceCardData;
  className?: string;
  currentUserId?: string | null;
  isAdmin?: boolean;
  categories?: Category[];
  districts?: District[];
  defaultExpanded?: boolean;
  prioritizeImage?: boolean;
}

export function PlaceCard({
  place,
  className,
  currentUserId = null,
  isAdmin = false,
  categories = [],
  districts = [],
  defaultExpanded = false,
  prioritizeImage = false,
}: PlaceCardProps) {
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const detailsId = useId();
  const [avgRating, setAvgRating] = useState(place.average_rating ?? 0);
  const [reviewCount, setReviewCount] = useState(place.review_count ?? 0);
  const [commentCount, setCommentCount] = useState(
    place.comment_count ?? place.review_count ?? 0
  );

  const hasRating = avgRating > 0;
  const isPending = place.status === 'PENDING';
  const canEdit = Boolean((currentUserId && place.submitted_by === currentUserId) || isAdmin);

  const hasCoords =
    place.latitude !== null &&
    place.latitude !== undefined &&
    place.longitude !== null &&
    place.longitude !== undefined &&
    Number.isFinite(place.latitude) &&
    Number.isFinite(place.longitude);

  const photos = place.image_urls?.length ? place.image_urls : place.cover_image_url ? [place.cover_image_url] : [];
  const placeHref = '/places/' + encodeURIComponent(place.slug);
  const summary = place.description?.trim() || place.why_special?.trim() || '';

  return (
    <>
      <article
        className={cn(
          'gem-card group relative flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-card transition-[transform,border-color] duration-200 ease-ui-out hover:border-primary/55',
          className
        )}
      >
        <div>
          <PlaceCardPhotos
            photos={photos}
            placeName={place.name}
            href={placeHref}
            prioritizeImage={prioritizeImage}
            pending={isPending}
          />

          <div className="space-y-3 px-4 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {place.districts && (
                  <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-primary-ink" />
                    <span className="truncate">{place.districts.name}</span>
                  </p>
                )}
                <Link href={placeHref} className="block hover:text-primary-ink focus-visible:text-primary-ink">
                  <h3 className="line-clamp-2 text-xl font-semibold leading-tight tracking-tight">{place.name}</h3>
                </Link>
              </div>
              <SaveBookmarkButton
                placeId={place.id}
                placeName={place.name}
                placeSlug={place.slug}
                initialSaved={Boolean(place.is_saved)}
                userId={currentUserId}
                size="sm"
                showLabel={false}
                className="size-9 shrink-0"
              />
            </div>

            {summary && <p className="line-clamp-2 text-sm leading-relaxed text-muted-foreground">{summary}</p>}

            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs">
              {place.categories && (
                <span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
                  <CategoryIcon slug={place.categories.slug} name={place.categories.name} icon={place.categories.icon} className="size-3.5 shrink-0 text-primary-ink" />
                  <span>{place.categories.name}</span>
                </span>
              )}
              <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary/12 px-2 py-1 font-semibold text-primary-ink" title={`Hidden Score: ${place.hidden_score} out of 100`}>
                <Lock aria-hidden="true" className="size-3.5" />
                <span>Hidden Score <span className="tabular-nums">{place.hidden_score}</span></span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-t pt-2">
              <HeartReactButton
                placeId={place.id}
                placeSlug={place.slug}
                initialCount={place.heart_count ?? 0}
                initialLiked={Boolean(place.is_hearted)}
                userId={currentUserId}
                size="sm"
              />
              <button
                type="button"
                onClick={() => setIsExpanded((open) => !open)}
                aria-label={`${commentCount} comments`}
                aria-controls={detailsId}
                aria-expanded={isExpanded}
                className="gem-card-action"
              >
                <MessageCircle aria-hidden="true" className="size-3.5" />
                <span className="tabular-nums">{commentCount}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsExpanded(true)}
                aria-label={hasRating ? `Rated ${avgRating.toFixed(1)} out of 5, ${reviewCount} ratings` : 'Rate this place'}
                aria-controls={detailsId}
                aria-expanded={isExpanded}
                className="gem-card-action"
              >
                <Star aria-hidden="true" className={cn('size-3.5', hasRating && 'fill-current text-primary-ink')} />
                <span className="tabular-nums">{hasRating ? avgRating.toFixed(1) : 'Rate'}</span>
              </button>
              {canEdit && (
                <button type="button" onClick={() => setIsEditOpen(true)} className="gem-card-action ml-auto">
                  <Pencil aria-hidden="true" className="size-3.5" /> Edit
                </button>
              )}
            </div>
          </div>
        </div>


        {/* ── Expandable Quick Peek Drawer (Map Pin, Google Directions, Notes, Quick Review) ── */}
        <div id={detailsId} className="gem-expand-grid" data-open={isExpanded} inert={!isExpanded}>
          <div className="gem-expand-inner">
            <div className="border-t border-border/70 bg-muted/25 p-4 space-y-3.5">
              {/* Highlight quote */}
              {place.why_special && (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary-ink mb-0.5">
                    What Makes It Special
                  </p>
                  <p className="text-xs text-foreground leading-relaxed">
                    {place.why_special}
                  </p>
                </div>
              )}

              {/* Quick Trip Metadata */}
              {(place.best_season || place.budget || place.travel_tips) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {place.best_season && (
                    <div className="flex items-start gap-2 rounded-xl border border-border/60 bg-background/80 p-2.5">
                      <Calendar className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase">
                          Best Time
                        </p>
                        <p className="font-medium text-foreground truncate">{formatVisitSeason(place.best_season)}</p>
                      </div>
                    </div>
                  )}
                  {place.budget && (
                    <div className="flex items-start gap-2 rounded-xl border border-border/60 bg-background/80 p-2.5">
                      <Wallet className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase">
                          Estimated Cost
                        </p>
                        <p className="font-medium text-foreground truncate">{place.budget}</p>
                      </div>
                    </div>
                  )}
                  {place.travel_tips && (
                    <div className="sm:col-span-2 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/8 p-2.5">
                      <Compass className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <p className="text-xs text-foreground leading-relaxed">
                        {place.travel_tips}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Pinned Location Quick Actions: View on Map + Google Maps Directions */}
              <div className="space-y-2 rounded-xl border border-border/70 bg-background p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-primary" />
                    <span>Exact Location</span>
                  </span>
                  {hasCoords && (
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {place.latitude!.toFixed(4)}° N, {place.longitude!.toFixed(4)}° E
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href={`/explore?view=map&place=${encodeURIComponent(place.slug)}`}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border bg-card hover:border-primary hover:text-primary px-3 text-xs font-semibold transition-colors"
                  >
                    <MapIcon className="h-3.5 w-3.5 text-primary" />
                    <span className="whitespace-nowrap">View on Map</span>
                  </Link>

                  {hasCoords ? (
                    <a
                      href={buildGoogleMapsDirectionsUrl(place.latitude!, place.longitude!)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border bg-card hover:border-primary hover:bg-primary/5 px-3 text-xs font-semibold text-foreground transition-colors"
                      title="Opens Google Maps directions from your starting point"
                    >
                      <GoogleMapsIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="whitespace-nowrap">Directions</span>
                    </a>
                  ) : (
                    <Link
                      href={`/places/${place.slug}#location-map`}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border bg-card hover:border-primary px-3 text-xs font-semibold text-foreground transition-colors"
                    >
                      <GoogleMapsIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="whitespace-nowrap">Map Details</span>
                    </Link>
                  )}
                </div>
              </div>

              {/* Inline Compact Rating & Comment Composer */}
              <PlaceReviewsSection
                placeId={place.id}
                placeSlug={place.slug}
                initialReviews={[]}
                initialAverageRating={avgRating}
                initialReviewCount={reviewCount}
                currentUserId={currentUserId}
                isAdmin={isAdmin}
                compact
                onStatsChange={(nextAvg, nextRevCount) => {
                  setAvgRating(nextAvg);
                  setReviewCount(nextRevCount);
                  setCommentCount((c) => Math.max(nextRevCount, c + 1));
                }}
              />
            </div>
          </div>
        </div>

        {/* ── Bottom Action Footer: Quick Details Toggle + Uncover This Gem CTA ── */}
        <div className="px-4 py-3 bg-muted/20 border-t border-border/70 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-expanded={isExpanded}
            aria-controls={detailsId}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border/80 bg-background hover:bg-muted px-3 text-xs font-semibold text-foreground transition-colors cursor-pointer shrink-0"
          >
            <span>{isExpanded ? 'Less' : 'Quick details'}</span>
            <ChevronDown
              className={cn(
                'h-3.5 w-3.5 text-muted-foreground transition-transform duration-200',
                isExpanded && 'rotate-180 text-primary'
              )}
            />
          </button>

          <Link
            href={`/places/${place.slug}`}
            className="flex-1 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground px-4 text-xs sm:text-sm font-bold transition-[transform,background-color] duration-150 active:scale-[0.98] shadow-xs whitespace-nowrap"
          >
            <span>View place</span>
            <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>
      </article>

      {/* Edit Modal */}
      {isEditOpen && (
        <EditPlaceModal
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          place={place}
          categories={categories}
          districts={districts}
          isAdmin={isAdmin}
        />
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PlaceCardSkeleton — loading placeholder used in Suspense boundaries
// ─────────────────────────────────────────────────────────────────────────────
export function PlaceCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card" aria-hidden="true">
      <div className="aspect-[16/11] bg-muted animate-pulse" />
      <div className="p-4 space-y-3">
        <div className="h-3 w-24 bg-muted rounded animate-pulse" />
        <div className="h-5 w-4/5 bg-muted rounded animate-pulse" />
        <div className="h-4 w-full bg-muted rounded animate-pulse" />
        <div className="flex gap-2 pt-2">
          <div className="h-8 w-14 bg-muted rounded-full animate-pulse" />
          <div className="h-8 w-14 bg-muted rounded-full animate-pulse" />
          <div className="h-8 flex-1 bg-muted rounded-xl animate-pulse" />
        </div>
      </div>
    </div>
  );
}
