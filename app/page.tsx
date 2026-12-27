import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import {
  ArrowRight,
  Compass,
  Map as MapIcon,
  MessageSquareText,
} from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { SmartSearchBar } from '@/components/search/SmartSearchBar'
import { FeaturedGemsClient } from '@/components/places/FeaturedGemsClient'
import { PlaceCardSkeleton } from '@/components/places/PlaceCard'
import { SubmissionOptions } from '@/components/places/SubmissionOptions'
import { getAroundNepalPlaces, getHomePlaceGroups, getCategories, getDistricts, getPlacesForCards } from '@/lib/queries/places'
import { getSafeServerUser } from '@/lib/supabase/server'
import { CategoryIcon } from '@/components/icons/CategoryIcon'
import { HeroSlideshow } from '@/components/home/HeroSlideshow'
import { ContributeHeading } from '@/components/home/ContributeHeading'
import { AroundNepal, AroundNepalFallback } from '@/components/home/AroundNepal'
import { DistrictPanorama } from '@/components/home/DistrictPanorama'
import { getHeroSlides } from '@/lib/queries/hero-slides'
import featuredStyles from '@/components/places/featured-gems.module.css'

const siteName = 'HiddenGems Nepal'
const description = 'Explore quiet trails, hilltop viewpoints, and local food across Nepal. Find places on the map and share your own discoveries.'
const previewImage = {
  url: '/hero/hidden-gems-nepal-preview.jpg',
  width: 1200,
  height: 630,
  type: 'image/jpeg',
  alt: 'HiddenGems Nepal over a photo of the turquoise Gokyo Lakes and Himalayan peaks in Solukhumbu.',
}

export const metadata: Metadata = {
  description,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName,
    title: siteName,
    description,
    images: [previewImage],
  },
  twitter: {
    card: 'summary_large_image',
    title: siteName,
    description,
    images: [previewImage],
  },
}

const DISTRICTS = [
  'Kathmandu', 'Pokhara', 'Chitwan', 'Mustang',
  'Solukhumbu', 'Banke', 'Palpa', 'Ilam', 'Dolpa', 'Humla',
]

const RECENT_PLACE_LIMIT = 12

interface HomePageProps {
  searchParams?: Promise<{
    feedPage?: string | string[]
  }>
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined
  const requestedPage = Number(resolvedParams?.feedPage)
  const feedPage = Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 2000 ? requestedPage : 1
  const userId = getSafeServerUser().then(({ user }) => user?.id ?? null)
  const placeGroups = userId.then(getHomePlaceGroups).catch(() => null)
  const heroSlides = getHeroSlides().catch(() => [])
  const aroundPlaces = userId.then(getAroundNepalPlaces).catch(() => null)

  return (
    <>
      <section className="site-shell home-hero">
        <div className="home-hero-frame">
          <div className="home-hero-content">
            <p className="home-hero-brand">
              <Image src="/icons/hidden-gems-pin.svg" alt="" width={27} height={32} loading="eager" />
              <span>HiddenGems <span>Nepal</span></span>
            </p>
            <h1 className="home-hero-title">
              Discover the Nepal that <em className="home-hero-highlight">most people miss.</em>
            </h1>
            <p className="home-hero-description">
              Find quiet waterfalls, small tea shops, and hilltop viewpoints shared by locals across Nepal.
            </p>
          </div>
          <HeroSlideshow slides={heroSlides} />
          <div className="home-hero-search">
            <SmartSearchBar />
            <div className="home-hero-links">
              <Link href="/explore" className={buttonVariants({ className: 'min-h-11 gap-2 px-4' })}>
                <Compass aria-hidden="true" className="size-4" /> Browse places
              </Link>
              <Link className="home-hero-link" href="/explore?view=map#explore-results">
                <MapIcon aria-hidden="true" className="size-4" /> Explore the map
                <ArrowRight aria-hidden="true" className="motion-arrow size-4" />
              </Link>
              <Link className="home-hero-link" href="#share-a-place">
                <MessageSquareText aria-hidden="true" className="size-4" /> Try the submission prompt
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Suspense fallback={<HomeDiscoveryFallback />}>
        <HomeDiscovery userId={userId} placeGroups={placeGroups} feedPage={feedPage} />
      </Suspense>

      <Suspense fallback={<AroundNepalFallback />}>
        <HomeAroundNepal places={aroundPlaces} userId={userId} />
      </Suspense>

      <section className="home-districts" aria-labelledby="home-districts">
        <DistrictPanorama />
        <div className="site-shell home-district-layout">
          <h2 id="home-districts" className="trail-heading scroll-mt-24">Explore across all 77 districts</h2>
          <ul className="home-district-list">
            {DISTRICTS.map((name) => (
              <li key={name}>
                <Link href={`/explore?district=${name === 'Pokhara' ? 'kaski' : encodeURIComponent(name.toLowerCase())}`}>
                  {name}
                  <ArrowRight aria-hidden="true" className="motion-arrow size-4" />
                </Link>
              </li>
            ))}
            <li className="home-district-more">
              <Link href="/explore">+67 more <ArrowRight aria-hidden="true" className="motion-arrow size-4" /></Link>
            </li>
          </ul>
        </div>
      </section>

      <section className="site-shell home-contribute" aria-label="Share a place">
        <div id="share-a-place" className="home-contribute-inner" tabIndex={-1}>
          <div className="home-contribute-intro">
            <ContributeHeading />
            <p>
              Want to share it? Start with what you know, or try the submission prompt for a quick first draft.
            </p>
          </div>
          <SubmissionOptions formHref="/submit" />
        </div>
      </section>
    </>
  )
}

async function HomeAroundNepal({ places, userId }: {
  places: Promise<Awaited<ReturnType<typeof getAroundNepalPlaces>> | null>
  userId: Promise<string | null>
}) {
  const [entries, owner] = await Promise.all([places, userId])
  return <AroundNepal places={entries} userId={owner} />
}

function HomeDiscoveryFallback() {
  return (
    <section className="site-shell home-featured" aria-busy="true" aria-labelledby="home-featured-loading">
      <h2 id="home-featured-loading" className="trail-heading">Community discoveries</h2>
      <p className="sr-only" role="status">Loading places…</p>
      <div className={`gem-card-grid mt-6 ${featuredStyles.ladder}`}>
        <div className={featuredStyles.step}><PlaceCardSkeleton /></div>
        <div className={`hidden sm:block ${featuredStyles.step}`}><PlaceCardSkeleton /></div>
        <div className={`hidden lg:block ${featuredStyles.step}`}><PlaceCardSkeleton /></div>
      </div>
    </section>
  )
}

async function HomeDiscovery({ userId, placeGroups, feedPage }: {
  userId: Promise<string | null>
  placeGroups: Promise<Awaited<ReturnType<typeof getHomePlaceGroups>> | null>
  feedPage: number
}) {
  const [categories, districts, groups, pendingPlaces, mixedRecentPlaces, currentUserId] = await Promise.all([
    getCategories(),
    getDistricts(),
    placeGroups,
    getPlacesForCards({ limit: 6 }, 'PENDING').catch(() => null),
    userId.then((id) => getPlacesForCards({ userId: id, offset: (feedPage - 1) * RECENT_PLACE_LIMIT, limit: RECENT_PLACE_LIMIT + 1 }, 'ALL')).catch(() => null),
    userId,
  ])

  return (
    <>
      <section className="site-shell home-featured scroll-mt-24" id="community-feed" aria-labelledby="home-featured">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="home-featured" className="trail-heading">Community discoveries</h2>
            <p className="mt-2 text-muted-foreground">Browse the latest community submissions, including places waiting for verification.</p>
          </div>
          <Link href="/explore" className="trail-text-link">
            View all gems <ArrowRight aria-hidden="true" className="motion-arrow size-4" />
          </Link>
        </div>

        <FeaturedGemsClient
          recentPlaces={groups?.recent.slice(0, RECENT_PLACE_LIMIT) ?? null}
          mixedRecentPlaces={mixedRecentPlaces?.slice(0, RECENT_PLACE_LIMIT) ?? null}
          feedPage={feedPage}
          hasNextPage={feedPage < 2000 && (mixedRecentPlaces?.length ?? 0) > RECENT_PLACE_LIMIT}
          pendingPlaces={pendingPlaces}
          sortedTopRated={groups?.topRated ?? null}
          sortedMostHidden={groups?.mostHidden ?? null}
          currentUserId={currentUserId}
          categories={categories}
          districts={districts}
        />
      </section>

      {categories.length > 0 && (
        <section className="site-shell home-categories" aria-labelledby="home-categories">
          <h2 id="home-categories" className="trail-heading trail-heading-small">
            What kind of place are you looking for?
          </h2>
          <ul className="home-category-list">
            {categories.map((category) => (
              <li key={category.id}>
                <Link href={`/explore?category=${encodeURIComponent(category.slug)}`} className="home-category-link">
                  <CategoryIcon slug={category.slug} name={category.name} className="size-5 shrink-0" />
                  <span>{category.name}</span>
                  <ArrowRight aria-hidden="true" className="motion-arrow ml-auto size-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
