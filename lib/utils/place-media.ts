const buckets = ['place-images', 'place-videos'] as const
type Bucket = typeof buckets[number]

export function placeStorageObject(source: string) {
  const storage = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!storage || !URL.canParse(storage) || !URL.canParse(source)) return null
  const url = new URL(source)
  if (url.origin !== new URL(storage).origin || url.username || url.password || url.search || url.hash) return null
  const path = url.pathname.split('/')
  if (path.slice(0, 5).join('/') !== '/storage/v1/object/public') return null
  const bucket = buckets.find((candidate) => candidate === path[5])
  if (!bucket || path.length < 8) return null
  try {
    const parts = path.slice(6).map(decodeURIComponent)
    if (parts.some((part) => !/^[a-zA-Z0-9._-]+$/.test(part) || part === '.' || part === '..')) return null
    return { bucket, parts, key: parts.join('/') }
  } catch {
    return null
  }
}

export function placeMediaUrl(placeId: string, source: string) {
  const object = placeStorageObject(source)
  return object ? `/api/media/${placeId}/${object.bucket}/${object.parts.map(encodeURIComponent).join('/')}` : source
}

export function isPlaceMediaBucket(value: string): value is Bucket {
  return buckets.some((bucket) => bucket === value)
}
