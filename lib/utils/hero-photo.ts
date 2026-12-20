export const HERO_STORAGE_PREFIX = '/storage/v1/object/public/place-images/'

export function getHeroStoragePhoto(src: string): URL | null {
  const storage = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!storage || !URL.canParse(storage) || !URL.canParse(src, storage)) return null

  const origin = new URL(storage).origin
  const photo = new URL(src, origin)
  if (
    photo.origin !== origin ||
    photo.username || photo.password || photo.search || photo.hash ||
    !photo.pathname.startsWith(HERO_STORAGE_PREFIX) ||
    photo.pathname.length === HERO_STORAGE_PREFIX.length ||
    /%(?:2f|5c|25)/i.test(photo.pathname)
  ) return null

  return photo
}

export function getEnhancedHeroPhoto(src: string): string | undefined {
  if (!URL.canParse(src)) return

  const uploaded = getHeroStoragePhoto(src)
  if (uploaded) {
    return '/api/hero-photo/' + uploaded.pathname.slice(HERO_STORAGE_PREFIX.length)
  }

  const photo = new URL(src)
  if (
    photo.origin === 'https://lh3.googleusercontent.com' &&
    !photo.username && !photo.password && !photo.search && !photo.hash &&
    /^\/grass-cs\/[\w-]+(?:=[\w-]+)?$/.test(photo.pathname)
  ) {
    photo.pathname = photo.pathname.replace(/=[\w-]+$/, '') + '=s2560'
    return photo.href
  }
}
