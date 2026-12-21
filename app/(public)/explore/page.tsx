import { Suspense } from 'react'
import type { Metadata } from 'next'
import Form from 'next/form'
import Link from 'next/link'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { getPlacesForCards, getPlacesForMap, getCategories, getDistricts, getPendingPlacePreviews } from '@/lib/queries/places'
import { getSafeServerUser } from '@/lib/supabase/server'
import { PlaceCardSkeleton } from '@/components/places/PlaceCard'
import { ExploreViewSwitcher } from '@/components/places/ExploreViewSwitcher'
import { VerificationFilters } from '@/components/places/PlaceVerification'
import { getMapboxPublicToken } from '@/lib/maps/server'
import { CategoryIcon } from '@/components/icons/CategoryIcon'
import { buttonVariants } from '@/components/ui/button'
import type { SortOption, Category, District, VerificationFilter } from '@/lib/types/places'

export async function generateMetadata({ searchParams }: { searchParams: Promise<ExploreParams> }): Promise<Metadata> {
  const { view } = await searchParams
  if (first(view) === 'map') {
    return {
      title: 'Interactive Map of Nepal',
      description: 'Find locally shared places on the map of Nepal, preview each pin, and get directions.',
    }
  }

  return {
    title: 'Explore Places in Nepal',
    description: 'Find quiet waterfalls, local cafés, viewpoints, and peaceful trails across Nepal. Filter by category or district.',
  }
}

type ExploreParams = Record<string, string | string[] | undefined>

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'newest', label: 'Newest First' },
  { value: 'highest_rated', label: 'Highest Rated' },
  { value: 'most_hidden', label: 'Most Hidden' },
  { value: 'most_reviewed', label: 'Most Reviewed' },
]

const fieldClass = 'mt-1.5 h-11 min-w-0 w-full rounded-lg border border-input bg-background px-2.5 text-sm font-medium transition-colors focus:border-ring'
const labelClass = 'block min-w-0 text-sm font-semibold'

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

function exploreHref(params: URLSearchParams, updates: Record<string, string | undefined>) {
  const next = new URLSearchParams(params)
  for (const [name, value] of Object.entries(updates)) {
    if (value) next.set(name, value)
    else next.delete(name)
  }
  const query = next.toString()
  return query ? '/explore?' + query : '/explore'
}

function PlacesGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading places" role="status">
      {Array.from({ length: 6 }, (_, index) => <PlaceCardSkeleton key={index} />)}
    </div>
  )
}

async function PlacesResults({
  search,
  categorySlug,
  districtSlug,
  sort,
  verification,
  categories,
  districts,
  viewMode,
  gridHref,
  mapHref,
  clearHref,
  selectedSlug,
}: {
  search?: string
  categorySlug?: string
  districtSlug?: string
  sort: SortOption
  verification: VerificationFilter
  categories: Category[]
  districts: District[]
  viewMode: 'grid' | 'map'
  gridHref: string
  mapHref: string
  clearHref?: string
  selectedSlug?: string
}) {
  const filters = { search, categorySlug, districtSlug }
  const isMap = viewMode === 'map'
  const showVerified = !isMap && verification !== 'pending'
  const showPending = !isMap && verification !== 'verified'
  const userPromise = showVerified ? getSafeServerUser().then(({ user }) => user) : Promise.resolve(null)
  const [places, pending, mapPins, user] = await Promise.all([
    showVerified ? userPromise.then((user) => getPlacesForCards({ ...filters, sort, limit: 24, userId: user?.id ?? null })).catch(() => null) : [],
    showPending ? getPendingPlacePreviews({ ...filters }).catch(() => null) : [],
    isMap ? getPlacesForMap(filters).catch(() => null) : [],
    userPromise,
  ])

  return (
    <ExploreViewSwitcher
      key={viewMode + '-' + (selectedSlug ?? '')}
      places={places ?? []}
      pending={pending ?? []}
      mapPins={mapPins ?? []}
      mapboxToken={isMap ? getMapboxPublicToken() : undefined}
      failed={mapPins === null || (places === null && (!showPending || pending === null)) || (pending === null && !showVerified)}
      partialFailure={showVerified && showPending && (places === null || pending === null)}
      currentUserId={user?.id ?? null}
      categories={categories}
      districts={districts}
      viewMode={viewMode}
      gridHref={gridHref}
      mapHref={mapHref}
      clearHref={clearHref}
      initialSelectedSlug={selectedSlug}
    />
  )
}

export default function ExplorePage({ searchParams }: { searchParams: Promise<ExploreParams> }) {
  return (
    <>
      <header className="trail-page-header">
        <div className="site-shell">
          <h1 className="trail-heading">Explore Places in Nepal</h1>
          <p className="max-w-xl text-muted-foreground">
            Find quiet waterfalls, peaceful trails, and small local spots across all 77 districts.
          </p>
        </div>
      </header>
      <Suspense fallback={<div className="site-shell py-8"><PlacesGridSkeleton /></div>}>
        <ExploreContent searchParams={searchParams} />
      </Suspense>
    </>
  )
}

async function ExploreContent({ searchParams }: { searchParams: Promise<ExploreParams> }) {
  const [params, categories, districts] = await Promise.all([searchParams, getCategories(), getDistricts()])
  const search = first(params.search)?.trim() || undefined
  const categorySlug = first(params.category) || undefined
  const districtSlug = first(params.district) || undefined
  const sort = SORT_OPTIONS.find(({ value }) => value === first(params.sort))?.value ?? 'newest'
  const statusParam = first(params.status)
  const verification = statusParam === 'verified' || statusParam === 'pending' ? statusParam : 'all'
  const viewMode = first(params.view) === 'map' ? 'map' : 'grid'
  const selectedSlug = first(params.place)
  const urlParams = new URLSearchParams()
  if (search) urlParams.set('search', search)
  if (categorySlug) urlParams.set('category', categorySlug)
  if (districtSlug) urlParams.set('district', districtSlug)
  if (sort !== 'newest') urlParams.set('sort', sort)
  if (verification !== 'all') urlParams.set('status', verification)
  if (viewMode === 'map') urlParams.set('view', 'map')
  if (selectedSlug) urlParams.set('place', selectedSlug)

  const hasActiveFilters = Boolean(search || categorySlug || districtSlug || sort !== 'newest' || (viewMode === 'grid' && verification !== 'all'))
  const activeFilters = [
    { key: 'search', label: search, name: 'search term' },
    { key: 'category', label: categories.find((category) => category.slug === categorySlug)?.name ?? categorySlug, name: 'category filter' },
    { key: 'district', label: districts.find((district) => district.slug === districtSlug)?.name ?? districtSlug, name: 'district filter' },
    { key: 'sort', label: sort === 'newest' ? undefined : SORT_OPTIONS.find(({ value }) => value === sort)?.label, name: 'custom sort' },
  ]
  const gridHref = exploreHref(urlParams, { view: undefined, place: undefined })
  const mapHref = exploreHref(urlParams, { view: 'map' })
  const clearHref = viewMode === 'map' ? '/explore?view=map' : '/explore'

  return (
    <div className="site-shell space-y-6 py-8 sm:py-10">
      <Form
        id="explore-filters"
        key={"filters-" + urlParams.toString()}
        action="/explore"
        scroll={false}
        className="scroll-mt-24 space-y-4 rounded-2xl border bg-card p-4 sm:p-5"
        aria-label="Search and filter places"
      >
        {viewMode === 'map' && <input type="hidden" name="view" value="map" />}
        {verification !== 'all' && <input type="hidden" name="status" value={verification} />}
        <label className={labelClass}>
          Search places
          <span className="relative mt-1.5 block">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              name="search"
              defaultValue={search}
              placeholder="Name or description"
              enterKeyHint="search"
              autoComplete="off"
              className="h-12 w-full rounded-lg border border-input bg-background pr-3 pl-10 text-base font-normal transition-colors placeholder:text-muted-foreground focus:border-ring"
            />
          </span>
        </label>

        <div className="grid grid-cols-2 items-end gap-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.85fr)_auto]">
          <label className={labelClass}>
            Category
            <select name="category" defaultValue={categorySlug ?? ''} className={fieldClass}>
              <option value="">All categories</option>
              {categories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            District
            <select name="district" defaultValue={districtSlug ?? ''} className={fieldClass}>
              <option value="">All districts</option>
              {districts.map((district) => <option key={district.id} value={district.slug}>{district.name}</option>)}
            </select>
          </label>
          <label className={labelClass}>
            Sort by
            <select name="sort" defaultValue={sort} className={fieldClass}>
              {SORT_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button type="submit" className={buttonVariants({ className: 'h-11 min-w-0 gap-2 px-2 md:px-5' })}>
            <SlidersHorizontal aria-hidden="true" className="hidden size-4 sm:block" /> Apply filters
          </button>
        </div>
      </Form>

      {hasActiveFilters && (
        <nav aria-label="Applied filters" className="flex flex-wrap items-center gap-2">
          {activeFilters.map(({ key, label, name }) => label && (
            <Link
              key={key}
              href={exploreHref(urlParams, { [key]: undefined, place: undefined })}
              aria-label={`Remove ${name}: ${label}`}
              scroll={false}
              className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 text-sm font-medium text-primary-ink transition-colors hover:bg-primary/20"
            >
              <span className="min-w-0 truncate">{label}</span><X aria-hidden="true" className="size-4 shrink-0" />
            </Link>
          ))}
          <Link href={clearHref} scroll={false} className="trail-text-link px-2">Clear all</Link>
        </nav>
      )}

      {categories.length > 0 && !categorySlug && (
        <div className="flex flex-wrap gap-2 px-1 pt-1 pb-2">
          {categories.map((category) => (
            <Link
              key={category.id}
              href={exploreHref(urlParams, { category: category.slug, place: undefined })}
              scroll={false}
              prefetch={false}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border bg-card px-3 text-sm font-medium transition-colors hover:border-primary hover:text-primary-ink"
            >
              <CategoryIcon slug={category.slug} name={category.name} className="size-4 text-primary" />
              {category.name}
            </Link>
          ))}
        </div>
      )}

      <div id="explore-results" className="scroll-mt-24">
        {viewMode === 'grid' && (
          <div className="mb-5">
            <VerificationFilters value={verification} links={{
              all: exploreHref(urlParams, { status: undefined }),
              verified: exploreHref(urlParams, { status: 'verified' }),
              pending: exploreHref(urlParams, { status: 'pending' }),
            }} />
          </div>
        )}
        <Suspense key={"results-" + urlParams.toString()} fallback={<PlacesGridSkeleton />}>
          <PlacesResults
            search={search}
            categorySlug={categorySlug}
            districtSlug={districtSlug}
            sort={sort}
            verification={verification}
            categories={categories}
            districts={districts}
            viewMode={viewMode}
            gridHref={gridHref}
            mapHref={mapHref}
            clearHref={hasActiveFilters ? clearHref : undefined}
            selectedSlug={selectedSlug}
          />
        </Suspense>
      </div>
    </div>
  )
}
