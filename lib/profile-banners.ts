export const profileBanners = [
  { id: 'sunrise', name: 'Sunrise', sharedPlaces: 0 },
  { id: 'cloudbank', name: 'Cloudbank', sharedPlaces: 0 },
  { id: 'pine-lines', name: 'Pine Lines', sharedPlaces: 0 },
  { id: 'glacier', name: 'Glacier', sharedPlaces: 3 },
  { id: 'alpenglow', name: 'Alpenglow', sharedPlaces: 5 },
  { id: 'summit-night', name: 'Summit Night', sharedPlaces: 7 },
] as const;

export type ProfileBannerId = typeof profileBanners[number]['id'];

export function getProfileBanner(value?: string | null) {
  return profileBanners.find(({ id }) => id === value) ?? profileBanners[0];
}
