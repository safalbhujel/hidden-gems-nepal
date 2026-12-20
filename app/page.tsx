import { Suspense } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  ArrowRight,
  Map as MapIcon,
} from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { SmartSearchBar } from '@/components/search/SmartSearchBar'
import { FeaturedGemsClient } from '@/components/places/FeaturedGemsClient'
import { getPlacesForCards, getCategories, getDistricts } from '@/lib/queries/places'
import { getSafeServerUser, getServerUserProfile } from '@/lib/supabase/server'
import { CategoryIcon } from '@/components/icons/CategoryIcon'
import { HeroSlideshow, type HeroSlide } from '@/components/home/HeroSlideshow'
import { WelcomeBanner } from '@/components/home/WelcomeBanner'
import type { PlaceCardData } from '@/lib/types/places'
import { getEnhancedHeroPhoto } from '@/lib/utils/hero-photo'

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
            <Link href="/" aria-label="HiddenGems Nepal home" className="inline-block rounded-lg">
              <Image
                src="/icons/HiddenGemsNepal_Affinityy.svg"
                alt=""
                width={160}
                height={120}
                loading="eager"
                className="home-hero-brand"
              />
            </Link>
            <Suspense>
              <HomeWelcome welcome={Boolean(resolvedParams?.welcome)} />
            </Suspense>

            <h1 className="home-hero-title">
              <span>Discover the</span>{' '}
              <span>Nepal that</span>{' '}
              <span>everyone misses.</span>
            </h1>
            <p className="home-hero-description">
              Quiet waterfalls, small tea shops, hilltop viewpoints, and peaceful spots
              across all 77 districts. Shared by locals who walk these trails every day.
            </p>
            <div className="home-hero-search">
              <SmartSearchBar />
              <Link className="home-map-link" href="/explore?view=map">
                <MapIcon aria-hidden="true" className="size-4" />
                Explore the map <ArrowRight aria-hidden="true" className="motion-arrow size-4" />
              </Link>
            </div>
          </div>

          <Suspense fallback={<HeroSlideshow slides={[]} />}>
            <HomeHeroPhotos newestPlaces={newestPlaces} />
          </Suspense>
        </div>
      </section>

      <Suspense fallback={<HomeDiscoveryFallback />}>
        <HomeDiscovery userId={userId} newestPlaces={newestPlaces} />
      </Suspense>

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

      <section className="site-shell home-contribute">
        <div className="home-contribute-inner">
          <div>
            <h2 className="trail-heading">Know a quiet spot near you?</h2>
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

async function HomeHeroPhotos({ newestPlaces }: { newestPlaces: Promise<PlaceCardData[] | null> }) {
  const places = (await newestPlaces) ?? []
  const slides: HeroSlide[] = []
  const seen = new Set<string>()

  for (const place of places) {
    const src = place.cover_image_url?.trim()
    if (!src || seen.has(src)) continue
    if (!/^https?:\/\//i.test(src) && !/^\/(?![\/\\])/.test(src)) continue

    seen.add(src)
    slides.push({
      src,
      enhancedSrc: getEnhancedHeroPhoto(src),
      name: place.name,
      district: place.districts?.name,
      slug: place.slug,
    })
    if (slides.length === 4) break
  }

  return <HeroSlideshow slides={slides} />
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
    <div className="site-shell flex min-h-55 items-center justify-center border-y text-sm text-muted-foreground" role="status">
      Loading places…
    </div>
  )
}

async function HomeDiscovery({ userId, newestPlaces: newestPlacesPromise }: {
  userId: Promise<string | null>
  newestPlaces: Promise<PlaceCardData[] | null>
}) {
  const [categories, districts, newestPlaces, topRatedPlaces, mostHiddenPlaces, currentUserId] = await Promise.all([
    getCategories(),
    getDistricts(),
    newestPlacesPromise,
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

      <section className="site-shell home-featured" aria-labelledby="home-featured">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="home-featured" className="trail-heading">Before It Gets Crowded</h2>
            <p className="mt-2 text-muted-foreground">Great spots that most travelers have not found yet.</p>
          </div>
          <Link href="/explore" className="trail-text-link">
            View all gems <ArrowRight aria-hidden="true" className="motion-arrow size-4" />
          </Link>
        </div>

        <FeaturedGemsClient
          recentPlaces={selectRecentPlaces(newestPlaces)}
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
