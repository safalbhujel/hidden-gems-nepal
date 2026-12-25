import 'server-only'
import { unstable_cache } from 'next/cache'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getEnhancedHeroPhoto, HERO_DEMO_PHOTOS, type HeroSlide } from '@/lib/utils/hero-photo'
import { placeMediaUrl } from '@/lib/utils/place-media'

const PHOTO_CANDIDATES = 24
const MAX_HERO_SLIDES = 12

export const HERO_SLIDES_TAG = 'hero-slides'

export const getHeroSlides = unstable_cache(async (): Promise<HeroSlide[]> => {
  const { data, error } = await createSupabaseAdminClient()
    .from('places')
    .select('id, name, slug, status, districts(name), place_images!inner(image_url, sort_order)')
    .in('status', ['APPROVED', 'PENDING'])
    .is('deleted_at', null)
    .or('status.eq.APPROVED,show_pending_details.eq.true')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(PHOTO_CANDIDATES)

  if (error) throw new Error('Could not load featured destination photos', { cause: error })

  const seen = new Set(HERO_DEMO_PHOTOS.map(({ src }) => src))
  const slides: HeroSlide[] = []
  for (const place of data ?? []) {
    const src = place.place_images
      ?.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map(({ image_url }) => image_url?.trim())
      .find((url) => url && !seen.has(url) && (/^https?:\/\//i.test(url) || /^\/(?![\/\\])/.test(url)))
    if (!src) continue

    const district = Array.isArray(place.districts) ? place.districts[0] : place.districts
    slides.push({ src: placeMediaUrl(place.id, src), enhancedSrc: getEnhancedHeroPhoto(src), name: place.name, district: district?.name, slug: place.slug, pending: place.status === 'PENDING' })
    seen.add(src)
    if (slides.length === MAX_HERO_SLIDES) break
  }
  return slides
}, ['hgn-hero-slides'], { revalidate: 300, tags: [HERO_SLIDES_TAG] })
