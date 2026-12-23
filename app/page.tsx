import { Suspense } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  ArrowRight,
  Bookmark,
  Compass,
  Map as MapIcon,
  Plus,
} from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { SmartSearchBar } from '@/components/search/SmartSearchBar'
import { FeaturedGemsClient } from '@/components/places/FeaturedGemsClient'
import { PlaceCardSkeleton } from '@/components/places/PlaceCard'
import { getPlacesForCards, getCategories, getDistricts, getPendingPlacePreviews } from '@/lib/queries/places'
import { getSafeServerUser, getServerUserProfile } from '@/lib/supabase/server'
import { CategoryIcon } from '@/components/icons/CategoryIcon'
import { HeroSlideshow } from '@/components/home/HeroSlideshow'
import { ContributeHeading } from '@/components/home/ContributeHeading'
import { getHeroSlides } from '@/lib/queries/hero-slides'
import { WelcomeBanner } from '@/components/home/WelcomeBanner'
import type { PlaceCardData } from '@/lib/types/places'
import { shuffleHeroSlides } from '@/lib/utils/hero-photo'

// SEO 
export const metadata = {
  description:
    'Find quiet waterfalls, small tea shops, hilltop viewpoints, and peaceful spots across all 77 districts of Nepal. Shared by locals who walk these trails every day.',
}

const DISTRICTS = [
  'Kathmandu', 'Pokhara', 'Chitwan', 'Mustang',
  'Solukhumbu', 'Banke', 'Palpa', 'Ilam', 'Dolpa', 'Humla',
]

const RECENT_PLACE_POOL = 24
const RECENT_PLACE_LIMIT = 10

const TRIP_IDEAS = [
  { title: 'High mountain trails', subject: 'Gokyo Lakes', district: 'solukhumbu', description: 'Glacial lakes and high paths in the Khumbu.', image: '/hero/gokyo-lakes.webp' },
  { title: 'Heritage walks', subject: 'Patan Durbar Square', district: 'lalitpur', description: 'Courtyards, brick alleys, and Newar architecture.', image: '/hero/patan-durbar-square.webp' },
  { title: 'Tea country', subject: 'Kanyam, Ilam', district: 'ilam', description: 'Green tea gardens and hill roads in eastern Nepal.', image: '/hero/kanyam-tea-gardens.webp' },
]

function selectRecentPlaces(places: PlaceCardData[] | null) {
  if (!places?.length) return places
  const [newest, ...remaining] = places
  for (let index = remaining.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    const place = remaining[index]
    remaining[index] = remaining[other]
    remaining[other] = place
  }
  return [newest, ...remaining.slice(0, RECENT_PLACE_LIMIT - 1)]
}

interface HomePageProps {
  searchParams?: Promise<{
    welcome?: string
    user?: string
  }>
}

export default async function HomePage({ searchParams }: HomePageProps = {}) {
  const resolvedParams = searchParams ? await searchParams : undefined
  const userId = getSafeServerUser().then(({ user }) => user?.id ?? null)
  const newestPlaces = userId.then((id) => getPlacesForCards({ sort: 'newest', limit: RECENT_PLACE_POOL, userId: id })).catch(() => null)

  return (
    <>
      <section className="site-shell home-hero">
        <div className="home-hero-frame">
          <div className="home-hero-content">
            <Suspense>
              <HomeWelcome welcome={Boolean(resolvedParams?.welcome)} />
            </Suspense>

            <h1 className="home-hero-title">
              Discover the Nepal that <em className="home-hero-highlight">most people miss.</em>
            </h1>
            <p className="home-hero-description">
              Find quiet waterfalls, small tea shops, and hilltop viewpoints shared by locals across Nepal.
            </p>
            <div className="home-hero-search">
              <SmartSearchBar />
              <div className="home-hero-links">
                <Link href="/explore" className={buttonVariants({ className: 'min-h-11 gap-2 px-4' })}>
                  <Compass aria-hidden="true" className="size-4" /> Browse places
                </Link>
                <Link className="home-map-link" href="/explore?view=map#explore-results">
                  <MapIcon aria-hidden="true" className="size-4" /> Explore the map
                  <ArrowRight aria-hidden="true" className="motion-arrow size-4" />
                </Link>
              </div>
            </div>
          </div>

          <Suspense fallback={<HeroSlideshow slides={[]} />}>
            <HomeHeroPhotos />
          </Suspense>
        </div>
      </section>

      <Suspense fallback={<HomeDiscoveryFallback />}>
        <HomeDiscovery userId={userId} newestPlaces={newestPlaces} />
      </Suspense>

      <section className="site-shell scroll-mt-24 py-12 sm:py-16" id="trip-ideas" aria-labelledby="trip-ideas-heading">
        <h2 id="trip-ideas-heading" className="trail-heading">Where to go next</h2>
        <p className="mt-2 max-w-xl text-muted-foreground">Start with a landscape you love and see what locals have shared nearby.</p>
        <ul className="home-trip-grid mt-6">
          {TRIP_IDEAS.map(({ title, subject, district, description, image }, index) => (
            <li key={district} className={index === 0 ? 'home-trip-feature' : undefined}>
              <Link href={`/explore?district=${district}`} className="home-trip-link group">
                <Image
                  src={image}
                  alt=""
                  fill
                  sizes={index === 0 ? '(max-width: 767px) 94vw, (max-width: 1280px) 54vw, 690px' : '(max-width: 639px) 94vw, (max-width: 1280px) 45vw, 525px'}
                  className="object-cover"
                />
                <span className="absolute inset-0 bg-linear-to-t from-black/95 via-black/40 to-transparent" />
                <span className="relative flex items-end justify-between gap-2">
                  <span>
                    <span className="block text-xs font-medium text-white/85">{subject}</span>
                    <span className="home-trip-title mt-1 block font-semibold tracking-tight">{title}</span>
                    <span className="mt-1 block text-sm text-white/90">{description}</span>
                  </span>
                  <ArrowRight aria-hidden="true" className="motion-arrow size-5 shrink-0" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-districts" aria-labelledby="home-districts">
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

      <section className="site-shell scroll-mt-24 py-12 sm:py-16" id="plan-a-visit" aria-labelledby="plan-a-visit-heading">
        <h2 id="plan-a-visit-heading" className="trail-heading">Plan a visit</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-3">
          {[
            { title: 'Get your bearings', description: 'See verified places on the terrain map before choosing a route.', href: '/explore?view=map#explore-results', icon: MapIcon },
            { title: 'Save your shortlist', description: 'Bookmark places and find them together when you’re ready to go.', href: '/profile?tab=saved', icon: Bookmark },
            { title: 'Share what you find', description: 'Add a place with photos, directions, and tips from your visit.', href: '/submit', icon: Plus },
          ].map(({ title, description, href, icon: Icon }) => (
            <li key={href}>
              <Link href={href} className="group block h-full rounded-xl border bg-card p-5 transition-colors hover:border-primary/55">
                <Icon aria-hidden="true" className="mb-4 size-6 text-primary-ink" />
                <span className="flex items-center justify-between gap-2 font-semibold">{title}<ArrowRight aria-hidden="true" className="motion-arrow size-4 shrink-0" /></span>
                <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">{description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="site-shell home-contribute">
        <div className="home-contribute-inner">
          <div>
            <ContributeHeading />
            <p>
              Tell us about your favorite tea shop, peaceful trail, or sunset spot. Help other travelers find places they will love.
            </p>
          </div>
          <Link href="/submit" className={buttonVariants({ variant: 'secondary', className: 'h-12 gap-3 px-5' })}>
            Share a Place <ArrowRight aria-hidden="true" className="motion-arrow size-4" />
          </Link>
        </div>
      </section>
    </>
  )
}

async function HomeHeroPhotos() {
  const slides = await getHeroSlides().catch(() => [])
  return <HeroSlideshow slides={shuffleHeroSlides(slides)} />
}

async function HomeWelcome({ welcome }: { welcome: boolean }) {
  const profile = await getServerUserProfile().catch(() => null)
  return (
    <WelcomeBanner
      initialUsername={profile?.username}
      initialAvatarUrl={profile?.avatarUrl}
      isWelcomeRedirect={welcome}
    />
  )
}

function HomeDiscoveryFallback() {
  return (
    <section className="site-shell home-featured" aria-busy="true" aria-labelledby="home-featured-loading">
      <h2 id="home-featured-loading" className="trail-heading">Community discoveries</h2>
      <p className="sr-only" role="status">Loading places…</p>
      <div className="gem-card-grid mt-6">
        <PlaceCardSkeleton />
        <div className="hidden sm:block"><PlaceCardSkeleton /></div>
        <div className="hidden lg:block"><PlaceCardSkeleton /></div>
      </div>
    </section>
  )
}

async function HomeDiscovery({ userId, newestPlaces: newestPlacesPromise }: {
  userId: Promise<string | null>
  newestPlaces: Promise<PlaceCardData[] | null>
}) {
  const [categories, districts, newestPlaces, pendingPlaces, topRatedPlaces, mostHiddenPlaces, currentUserId] = await Promise.all([
    getCategories(),
    getDistricts(),
    newestPlacesPromise,
    getPendingPlacePreviews({ limit: 6 }).catch(() => null),
    userId.then((id) => getPlacesForCards({ sort: 'highest_rated', limit: 6, userId: id })).catch(() => null),
    userId.then((id) => getPlacesForCards({ sort: 'most_hidden', limit: 6, userId: id })).catch(() => null),
    userId,
  ])

  return (
    <>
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

      <section className="site-shell home-featured scroll-mt-24" id="community-feed" aria-labelledby="home-featured">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="home-featured" className="trail-heading">Community discoveries</h2>
            <p className="mt-2 text-muted-foreground">See newly shared places and find spots verified by HiddenGems Nepal.</p>
          </div>
          <Link href="/explore" className="trail-text-link">
            View all gems <ArrowRight aria-hidden="true" className="motion-arrow size-4" />
          </Link>
        </div>

        <FeaturedGemsClient
          recentPlaces={selectRecentPlaces(newestPlaces)}
          pendingPlaces={pendingPlaces}
          sortedTopRated={topRatedPlaces}
          sortedMostHidden={mostHiddenPlaces}
          currentUserId={currentUserId}
          categories={categories}
          districts={districts}
        />
      </section>

    </>
  )
}
