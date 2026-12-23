import { ProfilePlacePhoto } from '@/components/profile/ProfilePlacePhoto'
import { placeMediaUrl } from '@/lib/utils/place-media'
import { getProfilePlacePhotos } from '@/lib/utils/media'

export type AdminGalleryPhoto = { id: string; image_url: string; sort_order: number | null; created_at?: string }

export function AdminPhoto({ placeId, photos, name, sizes }: { placeId: string; photos: AdminGalleryPhoto[]; name: string; sizes: string }) {
  const sources = getProfilePlacePhotos(photos.map((photo) => ({ ...photo, image_url: placeMediaUrl(placeId, photo.image_url) })))
  return <ProfilePlacePhoto photos={sources} name={name} decorative sizes={sizes} />
}
