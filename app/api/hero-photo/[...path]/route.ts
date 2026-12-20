import sharp from 'sharp'
import { getHeroStoragePhoto, HERO_STORAGE_PREFIX } from '@/lib/utils/hero-photo'

const MAX_SOURCE_BYTES = 8_000_000
const RASTER_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  if (path.some((segment) => segment === '.' || segment === '..' || /[/\\%]/.test(segment))) {
    return new Response(null, { status: 404 })
  }

  const source = getHeroStoragePhoto(HERO_STORAGE_PREFIX + path.map(encodeURIComponent).join('/'))
  if (!source) return new Response(null, { status: 404 })

  try {
    const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(8000) })
    if (!response.ok) return new Response(null, { status: 502 })

    const size = Number(response.headers.get('content-length'))
    const type = response.headers.get('content-type')?.split(';')[0] ?? ''
    if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_SOURCE_BYTES || !RASTER_TYPES.has(type)) {
      await response.body?.cancel()
      return new Response(null, { status: 415 })
    }

    const original = await response.arrayBuffer()
    if (original.byteLength > MAX_SOURCE_BYTES) return new Response(null, { status: 415 })

    const image = await sharp(original, { limitInputPixels: 40_000_000 })
      .autoOrient()
      .resize({ width: 1920, height: 1440, fit: 'inside', kernel: sharp.kernel.lanczos3 })
      .sharpen({ sigma: 0.6, m1: 0.35, m2: 0.85 })
      .webp({ quality: 93 })
      .toBuffer()

    return new Response(new Uint8Array(image), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
      },
    })
  } catch {
    return new Response(null, { status: 502 })
  }
}
