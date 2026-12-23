import { getHeroSlides } from '@/lib/queries/hero-slides'
import { limitPublicRequest } from '@/lib/security/rate-limit'

export async function GET(request: Request) {
  const limited = await limitPublicRequest('featured-photos', request)
  if (limited) return limited
  try {
    const slides = await getHeroSlides(request.signal)
    return Response.json(slides, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: 'Featured destination photos are unavailable.' }, { status: 503 })
  }
}
