import { approvedMetadata, placeJsonLd } from '@/lib/seo'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { headers } from 'next/headers'
import {
  MapPin,
  Star,
  Lock,
  ArrowLeft,
  Tag as TagIcon,
  Clock,
  Map as MapIcon,
} from 'lucide-react'
import type { Metadata } from 'next'
import { getPlaceBySlug, getCategories, getDistricts, getPlaceContributorContacts } from '@/lib/queries/places'
import { getSafeServerUser } from '@/lib/supabase/server'
import { PlaceGallery } from '@/components/places/PlaceGallery'
import { CopyPlaceLink } from '@/components/places/CopyPlaceLink'
import { PlaceMetadata } from '@/components/places/PlaceMetadata'
import { PlaceSocialMediaSources } from '@/components/places/PlaceSocialMediaSources'
import { PlaceEditTrigger } from '@/components/places/PlaceEditTrigger'
import { PlaceLocationMap } from '@/components/places/PlaceLocationMap'
import { getMapboxPublicToken } from '@/lib/maps/server'
import { PlaceReviewsSection } from '@/components/places/PlaceReviewsSection'
import { SocialContactLinks } from '@/components/profile/SocialContactLinks'
import { ExplorerLink } from '@/components/profile/ExplorerLink'
import { SharePendingPlace } from '@/components/places/SharePendingPlace'
import { explorerName } from '@/lib/profile-identity'
import { VerificationBadge } from '@/components/places/PlaceVerification'
import { HeartReactButton, SaveBookmarkButton } from '@/components/places/PlaceActionButtons'
import { GoogleMapsIcon } from '@/components/places/GoogleMapsIcon'
import { CategoryIcon } from '@/components/icons/CategoryIcon'
import { parseMediaSources } from '@/lib/utils/media'
import { buildGoogleMapsDirectionsUrl } from '@/lib/utils/geo'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'

interface PlaceDetailsPageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PlaceDetailsPageProps): Promise<Metadata> {
  const { slug } = await params
  const { user } = await getSafeServerUser()
  const place = await getPlaceBySlug(slug, user?.id ?? null)

  if (!place || (place.status !== 'APPROVED' && !(place.status === 'PENDING' && place.show_pending_details))) {
    return {
      robots: { index: false, follow: false },
      title: 'Place not found',
      description: 'Browse HiddenGems Nepal to find local places, viewpoints, and trails.',
    }
  }

  // Enhance approved results only. Preserve the existing pending share preview.
  if (place.status === 'APPROVED') return approvedMetadata(place)

  const coverImage = place.place_images[0]?.image_url
  const summary = place.description?.trim() || place.why_special?.trim() || `Find local tips and location details for ${place.name}.`
  const description = summary.replace(/\s+/g, ' ').slice(0, 160).trim()

  return {
    title: place.name,
    description,
    ...(place.status === 'PENDING' && { robots: { index: false } }),
    openGraph: {
      title: place.name,
      description,
      type: 'article',
      ...(coverImage && {
        images: [{ url: coverImage, alt: place.name }],
      }),
    },
    twitter: {
      card: 'summary_large_image',
      title: place.name,
      description,
      ...(coverImage && { images: [coverImage] }),
    },
  }
}

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex" aria-label={`Rating: ${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`h-4 w-4 ${
            star <= Math.round(rating)
              ? 'fill-amber-500 text-amber-500'
              : 'text-muted-foreground/30'
          }`}
        />
      ))}
    </div>
  )
}

export default async function PlaceDetailsPage({ params }: PlaceDetailsPageProps) {
  const { slug } = await params

  const { supabase, user } = await getSafeServerUser()

  const place = await getPlaceBySlug(slug, user?.id ?? null)
  if (!place) notFound()
  const mediaSources = parseMediaSources(place.video_url)

  const requestHeaders = await headers()
  const host = requestHeaders.get('host')
  const protocol = requestHeaders.get('x-forwarded-proto') === 'http' ? 'http' : 'https'
  const placePath = `/places/${encodeURIComponent(place.slug)}`
  const shareUrl = host ? `${protocol}://${host}${placePath}` : placePath

  const isAuthor = Boolean(user && place.submitted_by === user.id)
  const canEdit = isAuthor
  const isApproved = place.status === 'APPROVED'
  const contributorIds = new Set(place.reviews.map((review) => review.user_id))
  if (place.submitted_by) contributorIds.add(place.submitted_by)
  if (user) contributorIds.add(user.id)

  const [categories, districts, contacts] = await Promise.all([
    canEdit ? getCategories() : [],
    canEdit ? getDistricts() : [],
    user && isApproved ? getPlaceContributorContacts(supabase, [...contributorIds]) : null,
  ])

  const initialSaved = Boolean(place.is_saved)
  const submitter = place.submitted_by ? contacts?.[place.submitted_by] : undefined

  const hasRating = place.average_rating > 0
  const updated = new Date(place.updated_at || place.created_at)
  const hasTags = place.place_tags && place.place_tags.length > 0
  const isPending = place.status === 'PENDING'
  const hasCoords =
    place.latitude !== null &&
    place.longitude !== null &&
    Number.isFinite(place.latitude) &&
    Number.isFinite(place.longitude)

  return (
    <div className="place-detail min-h-screen bg-background">
      {/* Search markup only, using the same public data and CSP nonce as the page. */}
      {isApproved && (
        <script
          type="application/ld+json"
          nonce={requestHeaders.get('x-nonce') ?? undefined}
          dangerouslySetInnerHTML={{ __html: placeJsonLd(place) }}
        />
      )}
      {/* ── Back navigation bar ──────────────────────────────────────────── */}
      <div className="place-detail-toolbar sticky top-[var(--site-header-height)] z-30 border-b bg-background">
        <div className="site-shell py-3 flex items-center justify-between gap-3">
          <Link
            href="/explore"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
            Back to Explore
          </Link>

          {isApproved && <div className="flex items-center gap-2">
            <HeartReactButton
              placeId={place.id}
              placeSlug={place.slug}
              initialCount={place.heart_count}
              initialLiked={Boolean(place.is_hearted)}
              userId={user?.id ?? null}
              size="sm"
            />
            <SaveBookmarkButton
              placeId={place.id}
              placeName={place.name}
              placeSlug={place.slug}
              initialSaved={initialSaved}
              userId={user?.id ?? null}
              size="sm"
              showLabel
            />
          </div>}
        </div>
      </div>

      <div className="site-shell py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-10">
          {/* ═══════════════════════════════════════════════════════
              LEFT — Main content column
          ═══════════════════════════════════════════════════════ */}
          <div className="space-y-8 min-w-0">
            {isPending && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 sm:p-5 flex items-start gap-3.5 text-amber-900 dark:text-amber-200">
                <Clock className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs sm:text-sm">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-foreground">
                      Community Submission · Under Review
                    </span>
                  </div>
                  <p className="text-muted-foreground leading-relaxed text-xs">
                    The directions and details were shared by a community member and are awaiting verification.
                  </p>
                  {isAuthor && !place.show_pending_details && <SharePendingPlace id={place.id} slug={place.slug} />}
                </div>
              </div>
            )}

            {/* Title block */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="trail-heading">{place.name}</h1>

                {canEdit && (
                  <PlaceEditTrigger
                    place={place}
                    categories={categories}
                    districts={districts}
                  />
                )}
              </div>

              {/* Breadcrumb */}
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {place.categories && (
                  <>
                    <Link
                      href={`/explore?category=${place.categories.slug}`}
                      className="inline-flex items-center gap-1.5 hover:text-primary transition-colors font-medium"
                    >
                      <CategoryIcon
                        name={place.categories.name}
                        icon={place.categories.icon}
                        className="h-3.5 w-3.5 text-primary"
                      />
                      <span>{place.categories.name}</span>
                    </Link>
                    {place.districts && <span aria-hidden="true">·</span>}
                  </>
                )}
                {place.districts && (
                  <Link
                    href={`/explore?district=${place.districts.slug}`}
                    className="hover:text-primary transition-colors flex items-center gap-1"
                  >
                    <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>{place.districts.name}</span>
                    {place.districts.provinces && (
                      <span className="text-muted-foreground/60">
                        , {place.districts.provinces.name}
                      </span>
                    )}
                  </Link>
                )}
                {(isApproved || isPending) && <VerificationBadge pending={isPending} />}
              </div>

              <div>
                <ExplorerLink id={place.submitted_by} profile={place.publisher} prefix="Shared by" />
                <SocialContactLinks contact={submitter} name={explorerName(place.publisher)} />
              </div>

              {Number.isFinite(updated.getTime()) && (
                <p className="text-xs text-muted-foreground">
                  Last updated <time dateTime={updated.toISOString()}>{new Intl.DateTimeFormat('en-NP', { dateStyle: 'medium', timeZone: 'Asia/Kathmandu' }).format(updated)}</time>
                </p>
              )}

              {/* Rating + Hidden Score + Heart React */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {isApproved && (hasRating ? (
                  <div className="flex items-center gap-2">
                    <StarRating rating={place.average_rating} />
                    <span className="font-bold text-lg tabular-nums">
                      {place.average_rating.toFixed(1)}
                    </span>
                    <span className="text-muted-foreground text-sm">
                      ({place.review_count}{' '}
                      {place.review_count === 1 ? 'rating' : 'ratings'})
                    </span>
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground italic">No ratings yet</span>
                ))}

                <div className="flex items-center gap-1.5 bg-primary/8 border border-primary/20 px-3 py-1.5 rounded-full text-sm font-semibold text-primary-ink">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{place.hidden_score} Hidden Score</span>
                </div>

                {isApproved && <HeartReactButton
                  placeId={place.id}
                  placeSlug={place.slug}
                  initialCount={place.heart_count}
                  initialLiked={Boolean(place.is_hearted)}
                  userId={user?.id ?? null}
                  size="sm"
                  showLabel
                />}
              </div>

              {/* Tags */}
              {hasTags && (
                <div className="flex flex-wrap items-start gap-2 pt-1">
                  <TagIcon
                    className="h-4 w-4 mt-0.5 text-muted-foreground flex-shrink-0"
                    aria-label="Tags:"
                  />
                  {place.place_tags.map(({ tags }) =>
                    tags ? (
                      <Badge
                        key={tags.id}
                        variant="secondary"
                        className="rounded-full text-xs"
                      >
                        {tags.name}
                      </Badge>
                    ) : null
                  )}
                </div>
              )}
            </div>

            <PlaceGallery images={place.place_images} placeName={place.name} />

            <Separator />

            {/* Description */}
            <section className="space-y-3">
              <h2 className="text-xl font-bold">About This Place</h2>
              <p className="text-muted-foreground leading-relaxed whitespace-pre-wrap">
                {place.description}
              </p>
            </section>

            {/* Why Special */}
            {place.why_special && (
              <section className="space-y-3">
                <h2 className="text-xl font-bold">Why It&apos;s Special</h2>
                <div className="p-5 rounded-xl bg-primary/5 border border-primary/15">
                  <p className="text-foreground leading-relaxed whitespace-pre-wrap">
                    {place.why_special}
                  </p>
                </div>
              </section>
            )}

            {/* Trip details metadata grid */}
            <PlaceMetadata place={place} />

            {mediaSources.length > 0 && (
              <>
                <Separator />
                <PlaceSocialMediaSources
                  key={place.id}
                  sources={mediaSources}
                  placeName={place.name}
                />
              </>
            )}

            <Separator />

            {/* Live Pinned Location Map & Google Maps Directions */}
            <PlaceLocationMap
              mapboxToken={getMapboxPublicToken()}
              placeName={place.name}
              placeSlug={place.slug}
              latitude={place.latitude}
              longitude={place.longitude}
              districtName={place.districts?.name ?? null}
              landmarkText={place.map_url}
            />

            {isApproved && (
              <>
                <Separator />
                <PlaceReviewsSection
                  placeId={place.id}
                  placeSlug={place.slug}
                  initialReviews={place.reviews}
                  initialAverageRating={place.average_rating}
                  initialReviewCount={place.review_count}
                  currentUserId={user?.id ?? null}
                  contributorContacts={contacts ?? undefined}
                />
              </>
            )}
          </div>

          {/* ═══════════════════════════════════════════════════════
              RIGHT — Sticky sidebar
          ═══════════════════════════════════════════════════════ */}
          <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start" aria-label="Place actions">
            {/* React & Save Card */}
            {isApproved && <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-border bg-card p-5">
              <HeartReactButton
                placeId={place.id}
                placeSlug={place.slug}
                initialCount={place.heart_count}
                initialLiked={Boolean(place.is_hearted)}
                userId={user?.id ?? null}
                size="md"
                showLabel
                className="w-full rounded-xl"
              />
              <SaveBookmarkButton
                placeId={place.id}
                placeName={place.name}
                placeSlug={place.slug}
                initialSaved={initialSaved}
                userId={user?.id ?? null}
                size="md"
                showLabel
                className="w-full"
              />
            </div>}

            {/* Map & Directions Sidebar Card */}
            <div className="p-5 rounded-2xl border border-border bg-card space-y-3">
              <h3 className="font-bold text-base">Getting there</h3>
              <div className="space-y-2">
                <Link
                  href={`/explore?view=map&place=${encodeURIComponent(place.slug)}`}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background hover:border-primary hover:text-primary text-sm font-semibold transition-colors"
                >
                  <MapIcon className="h-4 w-4 text-primary" />
                  <span>View on Map</span>
                </Link>

                {hasCoords && (
                  <a
                    href={buildGoogleMapsDirectionsUrl(place.latitude!, place.longitude!)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold transition-[transform,background-color] active:scale-[0.98]"
                  >
                    <GoogleMapsIcon className="h-4 w-4 shrink-0" />
                    <span>Get Directions</span>
                  </a>
                )}
              </div>
            </div>

            {/* Quick info */}
            <div className="p-5 rounded-2xl border border-border bg-card space-y-4">
              <h3 className="font-bold text-base">Quick Info</h3>
              <dl className="space-y-3 text-sm">
                {place.categories && (
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Category</dt>
                    <dd>
                      <Link
                        href={`/explore?category=${place.categories.slug}`}
                        className="inline-flex items-center gap-1.5 font-medium hover:text-primary transition-colors"
                      >
                        <CategoryIcon
                          name={place.categories.name}
                          icon={place.categories.icon}
                          className="h-3.5 w-3.5 text-primary"
                        />
                        <span>{place.categories.name}</span>
                      </Link>
                    </dd>
                  </div>
                )}
                {place.districts && (
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">District</dt>
                    <dd>
                      <Link
                        href={`/explore?district=${place.districts.slug}`}
                        className="font-medium hover:text-primary transition-colors"
                      >
                        {place.districts.name}
                      </Link>
                    </dd>
                  </div>
                )}
                {place.districts?.provinces && (
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Province</dt>
                    <dd className="font-medium">{place.districts.provinces.name}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <dt className="text-muted-foreground">Hidden Score</dt>
                  <dd className="font-bold text-primary flex items-center gap-1">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    {place.hidden_score}
                  </dd>
                </div>
                {hasRating && (
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Rating</dt>
                    <dd className="font-bold flex items-center gap-1">
                      <Star
                        className="h-4 w-4 fill-amber-500 text-amber-500"
                        aria-hidden="true"
                      />
                      {place.average_rating.toFixed(1)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Share */}
            <div className="place-share-panel p-5 rounded-2xl border border-border bg-card space-y-3">
              <h3 className="font-bold text-base">Share</h3>
              <p className="text-xs text-muted-foreground">
                Share this spot with friends who enjoy quiet places in Nepal.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Check out ${place.name} on HiddenGems Nepal! ${shareUrl}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center h-9 rounded-lg border text-sm font-medium hover:bg-muted transition-colors"
                >
                  WhatsApp
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                    `Found ${place.name} on HiddenGems Nepal!`
                  )}&url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center h-9 rounded-lg border text-sm font-medium hover:bg-muted transition-colors"
                >
                  Twitter / X
                </a>
                <CopyPlaceLink path={placePath} />
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
