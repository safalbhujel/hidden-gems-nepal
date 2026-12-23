import 'server-only'
import { placeSearchFilter } from '@/lib/utils/place-search'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient, getSafeServerUser } from '@/lib/supabase/server'
import { parsePostgisPoint } from '@/lib/utils/geo'
import { placeMediaUrl } from '@/lib/utils/place-media'
import { parseMediaSources } from '@/lib/utils/media'
import { z } from 'zod'
import {
  getHeartIndex,
  getExtraCommentCounts,
  getExtraCommentsForPlace,
} from '@/lib/supabase/interactions'
import type {
  Category,
  District,
  GetPlacesOptions,
  PendingPlacePreview,
  Place,
  PlaceCardData,
  PlaceMapPin,
  Review,
  SortOption,
} from '@/lib/types/places'

export async function getPlaceContributorContacts(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  contributorIds: string[],
) {
  const lookups = []
  for (let offset = 0; offset < contributorIds.length; offset += 100) {
    lookups.push(supabase
      .from('profiles')
      .select('id, username, full_name, instagram_username, facebook_url, whatsapp_number')
      .in('id', contributorIds.slice(offset, offset + 100))
      .or('instagram_username.not.is.null,facebook_url.not.is.null,whatsapp_number.not.is.null'))
  }

  const results = await Promise.all(lookups)
  return Object.fromEntries(results.flatMap(({ data }) => (data ?? []).map((profile) => [profile.id, profile] as const)))
}

// ─────────────────────────────────────────────────────────────────────────────
// getPlacesForCards
// Public cards use approved places with their decoded coordinates and interaction counts.
// ─────────────────────────────────────────────────────────────────────────────
export async function getPendingPlacePreviews({ categorySlug, districtSlug, search, limit = 24 }: GetPlacesOptions = {}): Promise<PendingPlacePreview[]> {
  const { supabase, user } = await getSafeServerUser()
  if (!user) return []
  let query = supabase.from('places')
    .select('id,name,categories ( name,icon,slug ),districts ( name,slug )')
    .eq('status', 'PENDING')
    .eq('submitted_by', user.id)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (categorySlug) query = query.eq('categories.slug', categorySlug).not('categories', 'is', null)
  if (districtSlug) query = query.eq('districts.slug', districtSlug).not('districts', 'is', null)
  if (search?.trim()) query = query.ilike('name', `%${search.trim().replace(/\s+/g, ' ')}%`)

  const { data, error } = await query
  if (error) throw new Error('Could not load pending place previews', { cause: error })

  return (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    category: Array.isArray(row.categories) ? row.categories[0] ?? null : row.categories,
    district: (Array.isArray(row.districts) ? row.districts[0] : row.districts)?.name ?? null,
  }))
}

const getUserSavedPlaceIds = cache(async (userId: string): Promise<Set<string>> => {
  const supabase = await createSupabaseServerClient()
  const { data } = await supabase
    .from('saved_places')
    .select('place_id')
    .eq('user_id', userId)
  return new Set((data ?? []).map((row) => row.place_id))
})

export async function getPlacesForCards(
  options: GetPlacesOptions = {}
): Promise<PlaceCardData[]> {
  const {
    categorySlug,
    districtSlug,
    search,
    sort = 'newest',
    limit = 20,
    offset = 0,
    userId = null,
  } = options

  const supabase = createSupabaseAdminClient()

  let query = supabase
    .from('places')
    .select(
      `
      id,
      slug,
      name,
      status,
      submitted_by,
      hidden_score,
      average_rating,
      review_count,
      description,
      why_special,
      category_id,
      district_id,
      budget,
      best_season,
      travel_tips,
      location,
      map_url,
      categories ( id, name, icon, slug ),
      districts ( id, name, slug ),
      public_comments:reviews ( count ),
      my_rating:reviews ( rating ),
      place_images ( image_url, sort_order )
    `
    )
    .eq('status', 'APPROVED')
    .not('public_comments.comment', 'is', null)
    .eq('my_rating.user_id', userId ?? '00000000-0000-0000-0000-000000000000')
    .range(offset, offset + limit - 1)

  if (categorySlug) query = query.filter('categories.slug', 'eq', categorySlug).filter('categories', 'not.is', null)
  if (districtSlug) query = query.filter('districts.slug', 'eq', districtSlug).filter('districts', 'not.is', null)
  if (search && search.trim().length > 0) {
    const term = search.trim()
    query = query.or(placeSearchFilter(term))
  }

  const sortMap: Record<SortOption, { column: string; ascending: boolean }> = {
    newest: { column: 'created_at', ascending: false },
    highest_rated: { column: 'average_rating', ascending: false },
    most_hidden: { column: 'hidden_score', ascending: false },
    most_reviewed: { column: 'review_count', ascending: false },
  }

  const { column, ascending } = sortMap[sort]
  query = query.order(column, { ascending })

  const [placesRes, heartsIndex, extraCommentCounts, savedSet] = await Promise.all([
    query,
    getHeartIndex(),
    getExtraCommentCounts(),
    userId ? getUserSavedPlaceIds(userId) : Promise.resolve(new Set<string>()),
  ])

  if (placesRes.error) {
    throw new Error('Could not load place cards', { cause: placesRes.error })
  }

  const rows = placesRes.data ?? []

  return rows.map((row) => {
    const sortedImages = [...(row.place_images ?? [])].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    )

    const category = Array.isArray(row.categories) ? row.categories[0] : row.categories
    const district = Array.isArray(row.districts) ? row.districts[0] : row.districts
    const coords = parsePostgisPoint(row.location)
    const heartUsers = Array.isArray(heartsIndex[row.id]) ? heartsIndex[row.id] : []
    const extraComments = extraCommentCounts[row.id] ?? 0
    const reviewCount = row.review_count ?? 0

    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      status: (row.status as 'APPROVED' | 'PENDING' | string) ?? 'PENDING',
      submitted_by: row.submitted_by ?? null,
      hidden_score: row.hidden_score ?? 0,
      average_rating: row.average_rating ?? 0,
      review_count: reviewCount,
      comment_count: (row.public_comments?.[0]?.count ?? 0) + extraComments,
      my_rating: row.my_rating?.[0]?.rating,
      heart_count: heartUsers.length,
      is_hearted: userId ? heartUsers.includes(userId) : false,
      is_saved: savedSet.has(row.id),
      description: row.description ?? null,
      why_special: row.why_special ?? null,
      category_id: row.category_id ?? null,
      district_id: row.district_id ?? null,
      budget: row.budget ?? null,
      best_season: row.best_season ?? null,
      travel_tips: row.travel_tips ?? null,
      latitude: coords?.lat ?? null,
      longitude: coords?.lng ?? null,
      map_url: row.map_url ?? null,
      categories: category
        ? { id: category.id, name: category.name, icon: category.icon ?? null, slug: category.slug }
        : null,
      districts: district ? { id: district.id, name: district.name, slug: district.slug } : null,
      cover_image_url: sortedImages[0] ? placeMediaUrl(row.id, sortedImages[0].image_url) : null,
      image_count: sortedImages.length,
      image_urls: sortedImages.map(({ image_url }) => placeMediaUrl(row.id, image_url)),
    } satisfies PlaceCardData
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// getPlaceBySlug
// Fetches a single place with ALL related data for the details page.
// Decodes PostGIS `location`, includes reviews + follow-up comments & hearts.
// ─────────────────────────────────────────────────────────────────────────────
export async function getPlaceBySlug(
  slug: string,
  userId?: string | null
): Promise<Place | null> {
  const supabase = await createSupabaseServerClient()

  const query = supabase
    .from('places')
    .select(
      `
      id,
      name,
      slug,
      description,
      why_special,
      category_id,
      district_id,
      submitted_by,
      location,
      map_url,
      video_url,
      budget,
      best_time,
      best_season,
      difficulty,
      travel_tips,
      status,
      hidden_score,
      average_rating,
      review_count,
      created_at,
      updated_at,
      categories ( id, name, slug, description, icon, is_active ),
      districts ( id, name, slug, province_id, provinces ( id, name ) ),
      place_images ( id, place_id, image_url, sort_order, created_at ),
      place_tags ( place_id, tag_id, tags ( id, name, slug ) ),
      reviews (
        id,
        place_id,
        user_id,
        rating,
        comment,
        created_at,
        profiles ( username, full_name, avatar_url )
      )
    `
    )
    .eq('slug', slug)

  const owner = z.uuid().safeParse(userId)
  const { data, error } = await (owner.success
    ? query.or(`status.eq.APPROVED,submitted_by.eq.${owner.data}`)
    : query.eq('status', 'APPROVED')).single()

  if (error) {
    if (error.code === 'PGRST116') {
      return null
    }
    console.error('[getPlaceBySlug] Supabase error:', error.message)
    return null
  }

  if (!data) return null

  const [heartsIndex, extraComments] = await Promise.all([
    getHeartIndex(),
    getExtraCommentsForPlace(data.id),
  ])

  const place_images = [...(data.place_images ?? [])].map((image) => ({
    ...image,
    image_url: placeMediaUrl(data.id, image.image_url),
  })).sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  )

  const coords = parsePostgisPoint(data.location)
  const heartUsers = Array.isArray(heartsIndex[data.id]) ? heartsIndex[data.id] : []

  const dbReviews: Review[] = ((data.reviews ?? []) as unknown as Review[]).map((r) => ({
    ...r,
    source: 'review' as const,
    profiles: Array.isArray(r.profiles) ? (r.profiles[0] ?? null) : (r.profiles ?? null),
  }))

  const visibleComments = data.status === 'APPROVED' ? extraComments : extraComments.filter((comment) => comment.user_id === userId)
  const followUpComments: Review[] = visibleComments.map((c) => ({
    id: c.id,
    place_id: c.place_id,
    user_id: c.user_id,
    rating: c.rating ?? 0,
    comment: c.comment,
    created_at: c.created_at,
    source: 'comment' as const,
    profiles: {
      username: c.username,
      full_name: c.full_name,
      avatar_url: c.avatar_url,
    },
  }))

  const mergedReviews = [...dbReviews, ...followUpComments].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  )

  return {
    ...data,
    video_url: data.video_url ? JSON.stringify(parseMediaSources(data.video_url).map((source) => ({
      ...source,
      url: placeMediaUrl(data.id, source.url),
    }))) : null,
    location: null,
    latitude: coords?.lat ?? null,
    longitude: coords?.lng ?? null,
    categories: Array.isArray(data.categories) ? (data.categories[0] ?? null) : (data.categories ?? null),
    districts: Array.isArray(data.districts) ? (data.districts[0] ?? null) : (data.districts ?? null),
    place_images,
    place_tags: data.place_tags ?? [],
    reviews: mergedReviews,
    heart_count: heartUsers.length,
    is_hearted: userId ? heartUsers.includes(userId) : false,
  } as unknown as Place
}

// ─────────────────────────────────────────────────────────────────────────────
// getPlacesForMap
// Fetches approved places with valid PostGIS coordinates for Mapbox.
// ─────────────────────────────────────────────────────────────────────────────
export async function getPlacesForMap(
  options: GetPlacesOptions = {}
): Promise<PlaceMapPin[]> {
  const { categorySlug, districtSlug, search } = options
  const supabase = createSupabaseAdminClient()

  let query = supabase
    .from('places')
    .select(
      `
      id,
      slug,
      name,
      status,
      location,
      hidden_score,
      average_rating,
      review_count,
      categories ( name, icon, slug ),
      districts ( name, slug ),
      place_images ( image_url, sort_order )
    `
    )
    .eq('status', 'APPROVED')
    .not('location', 'is', null)

  if (categorySlug) query = query.filter('categories.slug', 'eq', categorySlug).filter('categories', 'not.is', null)
  if (districtSlug) query = query.filter('districts.slug', 'eq', districtSlug).filter('districts', 'not.is', null)
  if (search && search.trim().length > 0) {
    const term = search.trim()
    query = query.or(placeSearchFilter(term))
  }

  const { data, error } = await query

  if (error) {
    throw new Error('Could not load map pins', { cause: error })
  }

  return (data ?? []).flatMap((row) => {
    const coords = parsePostgisPoint(row.location)
    if (!coords) return []

    const sortedImages = [...(row.place_images ?? [])].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    )

    const category = Array.isArray(row.categories) ? row.categories[0] : row.categories
    const district = Array.isArray(row.districts) ? row.districts[0] : row.districts

    return [
      {
        id: row.id,
        slug: row.slug,
        name: row.name,
        status: (row.status as 'APPROVED' | 'PENDING' | string) ?? 'PENDING',
        latitude: coords.lat,
        longitude: coords.lng,
        hidden_score: row.hidden_score ?? 0,
        average_rating: row.average_rating ?? 0,
        review_count: row.review_count ?? 0,
        cover_image_url: sortedImages[0] ? placeMediaUrl(row.id, sortedImages[0].image_url) : null,
        category: category
          ? { name: category.name, icon: category.icon ?? null, slug: category.slug }
          : null,
        district: district ? { name: district.name, slug: district.slug } : null,
      } satisfies PlaceMapPin,
    ]
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// getCategories
// Fetches all active categories (cached 5m; errors throw so `[]` isn't pinned).
// ─────────────────────────────────────────────────────────────────────────────
const fetchCategoriesCached = unstable_cache(
  async (): Promise<Category[]> => {
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase
      .from('categories')
      .select('id, name, slug, description, icon, is_active')
      .eq('is_active', true)
      .order('name')

    if (error) {
      throw new Error(error.message)
    }

    return (data ?? []) as Category[]
  },
  ['hgn-categories'],
  { revalidate: 300, tags: ['categories'] }
)

export const getCategories = cache(async (): Promise<Category[]> => {
  try {
    return await fetchCategoriesCached()
  } catch (err) {
    console.error('[getCategories] Supabase error:', err instanceof Error ? err.message : err)
    return []
  }
})

// ─────────────────────────────────────────────────────────────────────────────
// getDistricts
// Fetches all districts with their province names (cached 5m; errors throw so `[]` isn't pinned).
// ─────────────────────────────────────────────────────────────────────────────
const fetchDistrictsCached = unstable_cache(
  async (): Promise<District[]> => {
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase
      .from('districts')
      .select('id, name, slug, province_id, provinces ( id, name )')
      .order('name')

    if (error) {
      throw new Error(error.message)
    }

    return (data ?? []) as unknown as District[]
  },
  ['hgn-districts'],
  { revalidate: 300, tags: ['districts'] }
)

export const getDistricts = cache(async (): Promise<District[]> => {
  try {
    return await fetchDistrictsCached()
  } catch (err) {
    console.error('[getDistricts] Supabase error:', err instanceof Error ? err.message : err)
    return []
  }
})
