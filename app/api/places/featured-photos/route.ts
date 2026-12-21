import { getHeroSlides } from '@/lib/queries/hero-slides'

export async function GET(request: Request) {
  try {
    const slides = await getHeroSlides(request.signal)
    return Response.json(slides, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: 'Featured destination photos are unavailable.' }, { status: 503 })
  }
}
