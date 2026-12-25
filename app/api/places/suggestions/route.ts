import type { NextRequest } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { limitPublicRequest } from '@/lib/security/rate-limit'
import { placeSearchFilter } from '@/lib/utils/place-search'

export async function GET(request: NextRequest) {
  const term = request.nextUrl.searchParams.get('q')?.trim() ?? ''
  if (term.length < 2 || term.length > 100 || !/[\p{L}\p{N}]/u.test(term)) return Response.json([])

  const limited = await limitPublicRequest('suggestions', request)
  if (limited) return limited

  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('places')
    .select('name, slug, districts(name), categories(name)')
    .eq('status', 'APPROVED')
    .is('deleted_at', null)
    .or(placeSearchFilter(term))
    .limit(8)
    .abortSignal(request.signal)

  if (error) return Response.json({ error: 'Search suggestions are unavailable.' }, { status: 503 })

  return Response.json((data ?? []).map((place) => ({
    name: place.name,
    slug: place.slug,
    district: (Array.isArray(place.districts) ? place.districts[0] : place.districts)?.name,
    category: (Array.isArray(place.categories) ? place.categories[0] : place.categories)?.name,
  })))
}
