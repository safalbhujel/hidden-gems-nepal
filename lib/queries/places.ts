import 'server-only'
import { placeSearchFilter } from '@/lib/utils/place-search'
import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient, getSafeServerUser } from '@/lib/supabase/server'
import { parsePostgisPoint } from '@/lib/utils/geo'
import { placeMediaUrl, placeStorageObject } from '@/lib/utils/place-media'
import { parseMediaSources } from '@/lib/utils/media'
import { getShortSocialLink, getSocialEmbed } from '@/lib/utils/social-embed'
import { z } from 'zod'
import type { QueryData } from '@supabase/supabase-js'
import type { SocialContact } from '@/lib/profile-social-contact'
import type { ExplorerIdentity } from '@/lib/profile-identity'
import {
  getPlaceHearts,
  getExtraCommentCounts,
  getExtraCommentsForPlace,
} from '@/lib/supabase/interactions'
import type {
  AroundNepalPlace,
  Category,
  District,
  GetPlacesOptions,
  Place,
  PlaceCardData,
  PlaceMapPin,
  Review,
  SortOption,
  VerificationFilter,
} from '@/lib/types/places'

type ContributorContact = SocialContact & { username: string | null; full_name: string | null }

export async function getPlaceContributorContacts(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  contributorIds: string[],
): Promise<Record<string, ContributorContact>> {
  if (!contributorIds.length) return {}
  const { data, error } = await supabase.rpc('place_contributor_contacts', { p_ids: contributorIds })
  if (error) return {}
  return data ?? {}
}

// ─────────────────────────────────────────────────────────────────────────────
// getPlacesForCards
// Public cards use approved places with their decoded coordinates and interaction counts.
// ─────────────────────────────────────────────────────────────────────────────
const CARD_FIELDS = `
  id, slug, name, status, submitted_by, created_at, hidden_score, average_rating, review_count,
  description, why_special, category_id, district_id, budget, best_season, travel_tips, location, map_url, video_url,
  categories ( id, name, icon, slug ),
  districts ( id, name, slug ),
  publisher:profiles!places_submitted_by_fkey ( username, full_name, avatar_url ),
  public_comments:reviews ( count ),
  my_rating:reviews ( rating ),
  place_images ( image_url, sort_order )` as const

const MEMBER_CARD_FIELDS = `${CARD_FIELDS}, my_bookmark:saved_places ( place_id )` as const
type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>

type CardStatus = 'APPROVED' | 'PENDING' | 'ALL'

function cardQuery(supabase: ServerClient, userId: string | null, home = false, status: CardStatus = 'APPROVED') {
  const table = supabase.from(home ? 'home_place_feed' : 'places')
  const query = (userId ? table.select(MEMBER_CARD_FIELDS) : table.select(CARD_FIELDS))
    .is('deleted_at', null)
    .not('public_comments.comment', 'is', null)
    .eq('my_rating.user_id', userId ?? '00000000-0000-0000-0000-000000000000')

  if (status === 'ALL') query.in('status', ['APPROVED', 'PENDING']).or('status.eq.APPROVED,show_pending_details.eq.true')
  else query.eq('status', status)
  if (status === 'PENDING') query.eq('show_pending_details', true)
  return userId ? query.eq('my_bookmark.user_id', userId) : query
}

type CardRow = QueryData<ReturnType<typeof cardQuery>>[number]

export async function getPlacesForCards({
  categorySlug,
  districtSlug,
  search,
  sort = 'newest',
  limit = 20,
  offset = 0,
  userId = null,
}: GetPlacesOptions = {}, status: CardStatus = 'APPROVED'): Promise<PlaceCardData[]> {
  const pending = status === 'PENDING'
  const supabase = status === 'APPROVED' ? await createSupabaseServerClient() : createSupabaseAdminClient()
  let query = cardQuery(supabase, pending ? null : userId, false, status).range(offset, offset + limit - 1)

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
  query = query.order(column, { ascending }).order('id', { ascending })

  const [{ data, error }, extraCommentCounts] = await Promise.all([
    query,
    pending ? {} : getExtraCommentCounts(),
  ])
  if (error) throw new Error('Could not load place cards', { cause: error })
  const rows = data ?? []
  const hearts = await getPlaceHearts(rows.filter((row) => row.status === 'APPROVED').map((row) => row.id), userId)
  return enrichPlaceCards(rows, hearts, extraCommentCounts)
}

export async function getHomePlaceGroups(userId: string | null) {
  const supabase = await createSupabaseServerClient()
  const [{ data, error }, extraCommentCounts] = await Promise.all([
    cardQuery(supabase, userId, true),
    getExtraCommentCounts(),
  ])
  if (error) throw new Error('Could not load home destinations', { cause: error })

  const rows = data ?? []
  const hearts = await getPlaceHearts(rows.map((row) => row.id), userId)
  const cards = new Map(enrichPlaceCards(rows, hearts, extraCommentCounts).map((card) => [card.id, card]))
  const ranked = (value: (row: CardRow) => number | string | null, limit: number) =>
    [...rows].sort((a, b) => {
      const left = value(a)
      const right = value(b)
      if (left === right) return b.id.localeCompare(a.id)
      if (left === null) return -1
      if (right === null) return 1
      return left > right ? -1 : 1
    }).slice(0, limit).map((row) => cards.get(row.id)!)

  return {
    recent: ranked((row) => row.created_at, 24),
    topRated: ranked((row) => row.average_rating === null ? null : Number(row.average_rating), 6),
    mostHidden: ranked((row) => row.hidden_score === null ? null : Number(row.hidden_score), 6),
  }
}

export async function getAroundNepalPlaces(userId: string | null): Promise<AroundNepalPlace[]> {
  const supabase = createSupabaseAdminClient()
  const batchSize = 150
  const rows: CardRow[] = []
  let afterId: string | undefined

  // Use the same public statuses as Community discoveries, including shared pending places.
  for (;;) {
    const query = cardQuery(supabase, userId, false, 'ALL').order('id').limit(batchSize)
    const { data, error } = await (afterId ? query.gt('id', afterId) : query)
    if (error) throw new Error('Could not load Around Nepal places', { cause: error })
    if (!data?.length) break
    rows.push(...data)
    if (data.length < batchSize) break
    afterId = data[data.length - 1].id
  }

  rows.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  return enrichPlaceCards(rows).map(({
    id, slug, name, status, description, hidden_score, budget, categories,
    districts, cover_image_url, is_saved, latitude, longitude,
  }) => ({
    id, slug, name, status, description, hidden_score, budget, categories,
    districts, cover_image_url, is_saved, latitude, longitude,
  }))
}

function enrichPlaceCards(
  rows: CardRow[],
  hearts: Awaited<ReturnType<typeof getPlaceHearts>> = {},
  extraCommentCounts: Awaited<ReturnType<typeof getExtraCommentCounts>> = {},
): PlaceCardData[] {
  return rows.map((row) => {
    const sortedImages = [...(row.place_images ?? [])].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
    )

    const category = Array.isArray(row.categories) ? row.categories[0] : row.categories
    const district = Array.isArray(row.districts) ? row.districts[0] : row.districts
    const coords = parsePostgisPoint(row.location)
    const heart = hearts[row.id]
    const extraComments = extraCommentCounts[row.id] ?? 0
    const reviewCount = row.review_count ?? 0

    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      status: (row.status as 'APPROVED' | 'PENDING' | string) ?? 'PENDING',
      submitted_by: row.submitted_by ?? null,
      publisher: Array.isArray(row.publisher) ? row.publisher[0] ?? null : row.publisher,
      hidden_score: row.hidden_score ?? 0,
      average_rating: row.average_rating ?? 0,
      review_count: reviewCount,
      comment_count: (row.public_comments?.[0]?.count ?? 0) + extraComments,
      my_rating: row.my_rating?.[0]?.rating,
      heart_count: heart?.count,
      is_hearted: heart?.liked,
      is_saved: 'my_bookmark' in row && Array.isArray(row.my_bookmark) && row.my_bookmark.length > 0,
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
      uploaded_video_urls: row.status === 'APPROVED'
        ? parseMediaSources(row.video_url)
          .filter(({ url }) => placeStorageObject(url)?.bucket === 'place-videos')
          .map(({ url }) => placeMediaUrl(row.id, url))
        : [],
    } satisfies PlaceCardData
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// getPlaceBySlug
// Fetches a single place with ALL related data for the details page.
// Decodes PostGIS `location`, includes reviews + follow-up comments & hearts.
// ─────────────────────────────────────────────────────────────────────────────
export const getPlaceBySlug = cache(async (slug: string, userId: string | null): Promise<Place | null> => {
  const { supabase } = await getSafeServerUser()
  const owner = z.uuid().safeParse(userId)
  const fields = `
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
      budget,
      best_time,
      best_season,
      difficulty,
      travel_tips,
      status,
      show_pending_details,
      hidden_score,
      average_rating,
      review_count,
      created_at,
      updated_at,
      categories ( id, name, slug, description, icon, is_active ),
      districts ( id, name, slug, province_id, provinces ( id, name ) ),
      publisher:profiles!places_submitted_by_fkey ( username, full_name, avatar_url ),
      place_images ( id, place_id, image_url, sort_order, created_at ),
      place_tags ( place_id, tag_id, tags ( id, name, slug ) )` as const
  const authorizedFields = `${fields}, video_url,
      reviews (
        id,
        place_id,
        user_id,
        rating,
        comment,
        created_at,
        profiles ( username, full_name, avatar_url )
      )` as const
  const visible = await (owner.success
    ? supabase.from('places').select(`${authorizedFields}, my_bookmark:saved_places ( place_id )`)
      .eq('slug', slug).eq('my_bookmark.user_id', owner.data).or(`status.eq.APPROVED,submitted_by.eq.${owner.data}`)
    : supabase.from('places').select(authorizedFields).eq('slug', slug).eq('status', 'APPROVED')).is('deleted_at', null).single()

  const publicPreview = visible.error?.code === 'PGRST116'
  const { data, error } = publicPreview
    ? await createSupabaseAdminClient().from('places').select(`${fields}, video_url`)
      .eq('slug', slug).eq('status', 'PENDING').eq('show_pending_details', true).is('deleted_at', null).single()
    : visible

  if (error) {
    if (error.code === 'PGRST116') {
      return null
    }
    console.error('[getPlaceBySlug] Supabase error:', error.message)
    return null
  }

  if (!data) return null

  const [hearts, extraComments] = data.status === 'APPROVED' ? await Promise.all([
    getPlaceHearts([data.id], userId),
    getExtraCommentsForPlace(data.id),
  ]) : [null, []]
  const heart = hearts?.[data.id]

  const place_images = [...(data.place_images ?? [])].map((image) => ({
    ...image,
    image_url: placeMediaUrl(data.id, image.image_url),
  })).sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  )

  const coords = parsePostgisPoint(data.location)
  const dbReviews: Review[] = (data.status === 'APPROVED' && 'reviews' in data ? (data.reviews ?? []) as unknown as Review[] : []).map((r) => ({
    ...r,
    source: 'review' as const,
    profiles: Array.isArray(r.profiles) ? (r.profiles[0] ?? null) : (r.profiles ?? null),
  }))

  const legacyAuthors = [...new Set(extraComments.map((comment) => comment.user_id))]
    .filter((id) => z.uuid().safeParse(id).success)
  const authorResult = legacyAuthors.length ? await supabase.rpc('explorer_identities', { p_ids: legacyAuthors }) : null
  const identities: Record<string, ExplorerIdentity> = authorResult?.data ?? {}
  const followUpComments: Review[] = extraComments.map((c) => ({
    id: c.id,
    place_id: c.place_id,
    user_id: c.user_id,
    rating: c.rating ?? 0,
    comment: c.comment,
    created_at: c.created_at,
    source: 'comment' as const,
    profiles: authorResult?.error ? {
      username: c.username,
      full_name: c.full_name,
      avatar_url: c.avatar_url,
    } : identities[c.user_id] ?? null,
  }))

  const mergedReviews = [...dbReviews, ...followUpComments].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  )

  // During review, public visitors can see linked social posts. The media route still protects uploaded videos.
  const mediaSources = parseMediaSources(data.video_url)
    .filter(({ url }) => !publicPreview || getSocialEmbed(url) || getShortSocialLink(url))
    .map((source) => ({ ...source, url: placeMediaUrl(data.id, source.url) }))

  return {
    ...data,
    video_url: mediaSources.length ? JSON.stringify(mediaSources) : null,
    location: null,
    latitude: coords?.lat ?? null,
    longitude: coords?.lng ?? null,
    categories: Array.isArray(data.categories) ? (data.categories[0] ?? null) : (data.categories ?? null),
    districts: Array.isArray(data.districts) ? (data.districts[0] ?? null) : (data.districts ?? null),
    publisher: Array.isArray(data.publisher) ? data.publisher[0] ?? null : data.publisher,
    place_images,
    place_tags: data.place_tags ?? [],
    reviews: mergedReviews,
    heart_count: heart?.count,
    is_hearted: heart?.liked,
    is_saved: 'my_bookmark' in data && Array.isArray(data.my_bookmark) && data.my_bookmark.length > 0,
  } as unknown as Place
})

// ─────────────────────────────────────────────────────────────────────────────
// getPlacesForMap
// Fetches approved places with valid PostGIS coordinates for Mapbox.
// ─────────────────────────────────────────────────────────────────────────────
export async function getPlacesForMap(
  options: GetPlacesOptions = {},
  verification: VerificationFilter = 'all',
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
    .in('status', verification === 'verified' ? ['APPROVED'] : verification === 'pending' ? ['PENDING'] : ['APPROVED', 'PENDING'])
    .is('deleted_at', null)
    .not('location', 'is', null)

  if (verification === 'pending') query = query.eq('show_pending_details', true)
  if (verification === 'all') query = query.or('status.eq.APPROVED,show_pending_details.eq.true')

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
// Cache public categories until a staff edit or the one-hour fallback expiry.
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
  { revalidate: 3600, tags: ['categories'] }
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
// Province edits invalidate this list because it embeds the province names.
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
  { revalidate: 3600, tags: ['districts'] }
)

export const getDistricts = cache(async (): Promise<District[]> => {
  try {
    return await fetchDistrictsCached()
  } catch (err) {
    console.error('[getDistricts] Supabase error:', err instanceof Error ? err.message : err)
    return []
  }
})
