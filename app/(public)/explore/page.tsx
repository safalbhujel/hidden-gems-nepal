import { Suspense } from 'react'
import type { Metadata } from 'next'
import Form from 'next/form'
import Link from 'next/link'
import { Search } from 'lucide-react'
import { cookies } from 'next/headers'
import { getPlacesForCards, getPlacesForMap, getCategories, getDistricts } from '@/lib/queries/places'
import { getSafeServerUser } from '@/lib/supabase/server'
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/admin/auth-edge'
import { PlaceCardSkeleton } from '@/components/places/PlaceCard'
import { ExploreViewSwitcher } from '@/components/places/ExploreViewSwitcher'
import { CategoryIcon } from '@/components/icons/CategoryIcon'
import { buttonVariants } from '@/components/ui/button'
import type { SortOption, Category, District } from '@/lib/types/places'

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

const fieldClass = 'h-11 min-w-0 w-full rounded-lg border border-input bg-background px-2.5 text-sm font-medium transition-colors focus:border-ring'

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
  categories,
  districts,
  viewMode,
  gridHref,
  mapHref,
  selectedSlug,
}: {
  search?: string
  categorySlug?: string
  districtSlug?: string
  sort: SortOption
  categories: Category[]
  districts: District[]
  viewMode: 'grid' | 'map'
  gridHref: string
  mapHref: string
  selectedSlug?: string
}) {
  const filters = { search, categorySlug, districtSlug }
  const isMap = viewMode === 'map'
  const userPromise = isMap ? Promise.resolve(null) : getSafeServerUser().then(({ user }) => user)
  const [places, mapPins, user, cookieStore] = await Promise.all([
    isMap ? [] : userPromise.then((user) => getPlacesForCards({ ...filters, sort, limit: 24, userId: user?.id ?? null })).catch(() => null),
    isMap ? getPlacesForMap(filters).catch(() => null) : [],
    userPromise,
    isMap ? null : cookies(),
  ])
  const { valid: isAdmin } = cookieStore
    ? await verifyAdminSessionToken(cookieStore.get(ADMIN_COOKIE_NAME)?.value)
    : { valid: false }

  return (
    <ExploreViewSwitcher
      key={viewMode + '-' + (selectedSlug ?? '')}
      places={places ?? []}
      mapPins={mapPins ?? []}
      failed={places === null || mapPins === null}
      currentUserId={user?.id ?? null}
      isAdmin={isAdmin}
      categories={categories}
      districts={districts}
      viewMode={viewMode}
      gridHref={gridHref}
      mapHref={mapHref}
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
  const viewMode = first(params.view) === 'map' ? 'map' : 'grid'
  const selectedSlug = first(params.place)
  const urlParams = new URLSearchParams()
  if (search) urlParams.set('search', search)
  if (categorySlug) urlParams.set('category', categorySlug)
  if (districtSlug) urlParams.set('district', districtSlug)
  if (sort !== 'newest') urlParams.set('sort', sort)
  if (viewMode === 'map') urlParams.set('view', 'map')
  if (selectedSlug) urlParams.set('place', selectedSlug)

  const hasActiveFilters = Boolean(search || categorySlug || districtSlug || sort !== 'newest')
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
        className="scroll-mt-24 space-y-4 rounded-xl border bg-card p-3 sm:p-4"
        aria-label="Search and filter places"
      >
        {viewMode === 'map' && <input type="hidden" name="view" value="map" />}
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            name="search"
            defaultValue={search}
            placeholder="Search by name or description…"
            aria-label="Search by name or description"
            enterKeyHint="search"
            autoComplete="off"
            className="h-12 w-full rounded-lg border border-input bg-background pr-3 pl-10 text-base transition-colors placeholder:text-muted-foreground focus:border-ring"
          />
        </div>

        <div className="grid grid-cols-2 items-center gap-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.85fr)_auto_auto]">
          <select name="category" aria-label="Category" defaultValue={categorySlug ?? ''} className={fieldClass}>
            <option value="">All Categories</option>
            {categories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}
          </select>
          <select name="district" aria-label="District" defaultValue={districtSlug ?? ''} className={fieldClass}>
            <option value="">All Districts</option>
            {districts.map((district) => <option key={district.id} value={district.slug}>{district.name}</option>)}
          </select>
          <select name="sort" aria-label="Sort places" defaultValue={sort} className={fieldClass}>
            {SORT_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="submit" className={buttonVariants({ className: 'h-11 px-6' })}>Apply</button>
          {hasActiveFilters && (
            <Link href={clearHref} scroll={false} className={buttonVariants({ variant: 'outline', className: 'h-11 px-4' })}>
              Clear
            </Link>
          )}
        </div>
      </Form>

      {categories.length > 0 && !categorySlug && (
        <div className="flex flex-wrap gap-2 px-1 pt-1 pb-2">
          {categories.map((category) => (
            <Link
              key={category.id}
              href={exploreHref(urlParams, { category: category.slug, place: undefined })}
              scroll={false}
              prefetch={false}
              className="inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border bg-card px-3 text-sm font-medium transition-colors hover:border-primary hover:text-primary"
            >
              <CategoryIcon slug={category.slug} name={category.name} className="size-4 text-primary" />
              {category.name}
            </Link>
          ))}
        </div>
      )}

      {hasActiveFilters && (search || categorySlug || districtSlug) && (
        <p className="text-sm text-muted-foreground">
          Showing results
          {search && <> for &ldquo;<strong>{search}</strong>&rdquo;</>}
          {categorySlug && <> in <strong>{categories.find((category) => category.slug === categorySlug)?.name ?? categorySlug}</strong></>}
          {districtSlug && <>{categorySlug ? ', ' : ' in '}<strong>{districts.find((district) => district.slug === districtSlug)?.name ?? districtSlug}</strong></>}
        </p>
      )}

      <div id="explore-results" className="scroll-mt-24">
        <Suspense key={"results-" + urlParams.toString()} fallback={<PlacesGridSkeleton />}>
          <PlacesResults
            search={search}
            categorySlug={categorySlug}
            districtSlug={districtSlug}
            sort={sort}
            categories={categories}
            districts={districts}
            viewMode={viewMode}
            gridHref={gridHref}
            mapHref={mapHref}
            selectedSlug={selectedSlug}
          />
        </Suspense>
      </div>
    </div>
  )
}
