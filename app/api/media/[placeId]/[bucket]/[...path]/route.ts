import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/operations/access'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseServerClient, getActiveUser } from '@/lib/supabase/server'
import { limitPublicRequest } from '@/lib/security/rate-limit'
import { parseMediaSources } from '@/lib/utils/media'
import { isPlaceMediaBucket, placeStorageObject } from '@/lib/utils/place-media'

const noStore = { 'Cache-Control': 'private, no-store' }
const unavailable = () => new NextResponse(null, { status: 404, headers: noStore })
const paramsSchema = z.object({
  placeId: z.uuid(),
  bucket: z.string().refine(isPlaceMediaBucket),
  path: z.array(z.string().min(1).max(180).regex(/^[a-zA-Z0-9._-]+$/).refine((part) => part !== '.' && part !== '..')).min(2).max(5),
})

export async function GET(request: Request, context: RouteContext<'/api/media/[placeId]/[bucket]/[...path]'>) {
  const params = paramsSchema.safeParse(await context.params)
  if (!params.success) return unavailable()
  const { placeId, bucket, path } = params.data
  if (!z.uuid().safeParse(path[0]).success) return unavailable()
  const limited = await limitPublicRequest('media', request)
  if (limited) return limited
  try {
    const database = createSupabaseAdminClient()
    const { data: place, error } = await database.from('places').select('id,status,show_pending_details,submitted_by,video_url,place_images(image_url)').eq('id', placeId).is('deleted_at', null).maybeSingle()
    if (error || !place) return unavailable()
    const publicPhoto = bucket === 'place-images' && place.status === 'PENDING' && place.show_pending_details
    if (place.status !== 'APPROVED' && !publicPhoto) {
      const supabase = await createSupabaseServerClient()
      const user = await getActiveUser(supabase)
      if (!user) return unavailable()
      if (user.id !== place.submitted_by && !await requireAdmin(supabase).then(() => true, () => false)) return unavailable()
    }
    const key = path.join('/')
    const sources = bucket === 'place-images' ? place.place_images.map(({ image_url }) => image_url) : parseMediaSources(place.video_url).map(({ url }) => url)
    if (!sources.some((source) => {
      if (typeof source !== 'string') return false
      const object = placeStorageObject(source)
      return object?.bucket === bucket && object.key === key
    })) return unavailable()
    // Only serve originals belonging to the submission owner, including videos outside a per-place folder.
    if (path[0] !== place.submitted_by || (bucket === 'place-images' && path[1] !== placeId)) return unavailable()
    const { data } = await database.storage.from(bucket).createSignedUrl(key, 60)
    if (!data?.signedUrl) return unavailable()
    return NextResponse.redirect(data.signedUrl, { status: 307, headers: noStore })
  } catch {
    return unavailable()
  }
}
