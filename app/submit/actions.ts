'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { HERO_SLIDES_TAG } from '@/lib/queries/hero-slides';
import { z } from 'zod';
import { createSupabaseServerClient, getActiveUser } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { detectPlatform, type MediaSource } from '@/lib/utils/media';
import { placeMediaUrl } from '@/lib/utils/place-media';
import { DEFAULT_HIDDEN_SCORE, HIDDEN_SCORE_ERROR, parseHiddenScore } from '@/lib/utils/hidden-score';
import { isHttpUrl } from '@/lib/utils/geo';
import { isWithinNepal } from '@/lib/constants/maps';
import { allowUserWrite } from '@/lib/security/rate-limit';
import { encodePhoto, maxUploadBytes, videoExtension } from '@/lib/security/upload';
import type { PlaceCardData } from '@/lib/types/places';

export interface SubmitPlaceState {
  error?: string;
  success?: boolean;
  warning?: string;
  submittedPlace?: PlaceCardData;
  submittedMedia?: MediaSource[];
}

const plainText = (max: number) => z.string().trim().max(max).refine((value) => !value.includes('\0'));
const coordinates = z.string().regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i).pipe(z.coerce.number()).nullable();
const fields = z.object({
  name: plainText(140).refine(Boolean),
  category_id: z.uuid(),
  district_id: z.uuid(),
  description: plainText(6000).refine(Boolean),
  why_special: plainText(3000).refine(Boolean),
  address: plainText(2048).nullable(),
  latitude: coordinates,
  longitude: coordinates,
  budget: plainText(150).nullable(),
  best_season: plainText(150).nullable(),
  travel_tips: plainText(3000).nullable(),
});
const mediaLinks = z.array(z.object({
  url: z.string().trim().refine(isHttpUrl),
  title: plainText(150).optional(),
  author: plainText(150).optional(),
})).max(12);
const linkedPhotos = z.array(z.string().trim().refine(isHttpUrl)).max(12);

function parseJsonList(raw: FormDataEntryValue | null) {
  if (raw === null || raw === '') return [];
  if (typeof raw !== 'string' || raw.length > 30000) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

export async function submitPlace(formData: FormData): Promise<SubmitPlaceState> {
  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);
  if (!user) return { error: 'You must be logged in to submit a hidden gem.' };

  const names = ['name', 'category_id', 'district_id', 'description', 'why_special', 'address',
    'latitude', 'longitude', 'budget', 'best_season', 'travel_tips'];
  const parsed = fields.safeParse(Object.fromEntries(names.map((name) => {
    const value = formData.get(name);
    return [name, typeof value === 'string' ? value.trim() || null : value];
  })));
  if (!parsed.success) return { error: 'Check the destination details and map coordinates.' };
  const { latitude, longitude, address, ...details } = parsed.data;
  if ((longitude !== null || latitude !== null) &&
    (longitude === null || latitude === null || !isWithinNepal(longitude, latitude))) {
    return { error: 'Choose a valid map location within Nepal.' };
  }

  const scoreField = formData.get('hidden_score');
  const hiddenScore = scoreField === null ? DEFAULT_HIDDEN_SCORE : parseHiddenScore(scoreField);
  if (hiddenScore === null) return { error: HIDDEN_SCORE_ERROR };

  const links = mediaLinks.safeParse(parseJsonList(formData.get('media_sources_json')));
  if (!links.success) return { error: 'Use valid HTTP or HTTPS links for media sources.' };
  const mediaSources: MediaSource[] = links.data.map((link) => ({ ...link, platform: detectPlatform(link.url) }));

  let photos = formData.getAll('photos');
  if (photos.length === 0) {
    const urls = linkedPhotos.safeParse(parseJsonList(formData.get('image_urls_json')));
    if (!urls.success) return { error: 'Use valid HTTP or HTTPS photo links.' };
    photos = [...urls.data, ...formData.getAll('image_files')];
  }
  const requestedPhotos = photos.filter((photo) => typeof photo === 'string' ? photo.trim() !== '' : photo.size > 0);
  if (!requestedPhotos.length) return { error: 'Add at least one place photo.' };
  const videos = formData.getAll('video_files');
  if (requestedPhotos.length > 12 || videos.length > 4) return { error: 'Use at most 12 photos and 4 video uploads.' };
  const uploadedBytes = [...requestedPhotos, ...videos].reduce((size, item) => size + (typeof item === 'string' ? 0 : item.size), 0);
  if (uploadedBytes > 3_800_000) return { error: 'Use smaller attachments or share a video link.' };
  if (!await allowUserWrite('place-submit', user.id)) return { error: 'Please wait before submitting another place.' };

  const images: Array<Buffer | string> = [];
  for (const photo of requestedPhotos) {
    if (typeof photo === 'string') {
      if (!isHttpUrl(photo)) return { error: 'Use a valid HTTP or HTTPS photo link.' };
      images.push(photo.trim());
    } else {
      const encoded = await encodePhoto(photo);
      if (!encoded || encoded.length > maxUploadBytes) return { error: 'Choose a valid JPEG, PNG, or WebP photo under 3.5 MB.' };
      images.push(encoded);
    }
  }

  const videoUploads: Array<{ file: File; extension: string }> = [];
  for (const file of videos) {
    const extension = file instanceof File ? await videoExtension(file) : null;
    if (!extension || typeof file === 'string') return { error: 'Choose a valid MP4, WebM, or MOV video under 3.5 MB.' };
    videoUploads.push({ file, extension });
  }

  const slugBase = details.name.toLowerCase().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');
  const slug = `${slugBase || 'hidden-gem'}-${crypto.randomUUID().slice(0, 8)}`;
  const hasCoords = latitude !== null && longitude !== null;
  const location = hasCoords ? `POINT(${longitude} ${latitude})` : null;
  const dbClient = createSupabaseAdminClient();
  const placeId = crypto.randomUUID();
  const imageStorage = dbClient.storage.from('place-images');
  const videoStorage = dbClient.storage.from('place-videos');
  const uploadedImages: string[] = [];
  const uploadedVideos: string[] = [];

  const imageUrlsToInsert: string[] = [];
  for (const image of images) {
    if (typeof image === 'string') {
      imageUrlsToInsert.push(image);
      continue;
    }
    const path = `${user.id}/${placeId}/${crypto.randomUUID()}.webp`;
    const { error } = await imageStorage.upload(path, image, { contentType: 'image/webp' });
    if (error) continue;
    uploadedImages.push(path);
    imageUrlsToInsert.push(imageStorage.getPublicUrl(path).data.publicUrl);
  }
  if (!imageUrlsToInsert.length) return { error: 'The photos could not be saved. Try uploading a photo again.' };

  const discardUploads = () => Promise.allSettled([
    ...(uploadedImages.length ? [imageStorage.remove(uploadedImages)] : []),
    ...(uploadedVideos.length ? [videoStorage.remove(uploadedVideos)] : []),
  ]);

  for (const { file, extension } of videoUploads) {
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error } = await videoStorage.upload(path, file, { contentType: file.type });
    if (error) {
      await discardUploads();
      return { error: 'The video could not be saved. Please try again.' };
    }
    uploadedVideos.push(path);
    mediaSources.push({
      url: videoStorage.getPublicUrl(path).data.publicUrl,
      platform: 'video',
      title: file.name.replace(/\.[^/.]+$/, '').slice(0, 150),
    });
  }

  const receiptColumns = `
      id,
      slug,
      name,
      status,
      submitted_by,
      hidden_score,
      average_rating,
      review_count,
      description,
      why_special,
      category_id,
      district_id,
      budget,
      best_season,
      travel_tips,
      map_url,
      categories ( id, name, icon, slug ),
      districts ( id, name, slug ),
      publisher:profiles!places_submitted_by_fkey ( username, full_name, avatar_url )
    `;
  const { data, error: insertError, status } = await dbClient
    .rpc('create_place_submission', {
      p_place: {
        id: placeId,
        ...details,
        slug,
        submitted_by: user.id,
        location,
        map_url: address,
        video_url: mediaSources.length ? JSON.stringify(mediaSources) : null,
        hidden_score: hiddenScore,
      },
      p_photos: imageUrlsToInsert,
    })
    .select(receiptColumns)
    .single();

  let insertedPlace = data;
  if (!insertedPlace) {
    if (status >= 400 && status < 500 && insertError?.code !== 'PGRST116') {
      await discardUploads();
    } else {
      // A missing response can follow a committed write. Preserve the uploads while recovering the receipt.
      const { data: recovered } = await dbClient.from('places').select(receiptColumns).eq('id', placeId).maybeSingle();
      insertedPlace = recovered;
    }
    if (!insertedPlace) return { error: 'The place could not be submitted. Please try again.' };
  }

  updateTag(HERO_SLIDES_TAG);
  revalidatePath('/explore');
  revalidatePath('/');
  revalidatePath('/profile');
  revalidatePath(`/explorers/${user.id}`);
  revalidatePath('/admin', 'layout');

  const categoryObj = Array.isArray(insertedPlace.categories)
    ? insertedPlace.categories[0]
    : insertedPlace.categories;
  const districtObj = Array.isArray(insertedPlace.districts)
    ? insertedPlace.districts[0]
    : insertedPlace.districts;

  const submittedPlace: PlaceCardData = {
    id: insertedPlace.id,
    slug: insertedPlace.slug,
    name: insertedPlace.name,
    status: insertedPlace.status ?? 'PENDING',
    submitted_by: insertedPlace.submitted_by ?? user.id,
    publisher: Array.isArray(insertedPlace.publisher) ? insertedPlace.publisher[0] ?? null : insertedPlace.publisher,
    hidden_score: insertedPlace.hidden_score ?? hiddenScore,
    average_rating: insertedPlace.average_rating ?? 0,
    review_count: insertedPlace.review_count ?? 0,
    comment_count: 0,
    heart_count: 0,
    is_hearted: false,
    is_saved: false,
    description: insertedPlace.description ?? null,
    why_special: insertedPlace.why_special ?? null,
    category_id: insertedPlace.category_id ?? null,
    district_id: insertedPlace.district_id ?? null,
    budget: insertedPlace.budget ?? null,
    best_season: insertedPlace.best_season ?? null,
    travel_tips: insertedPlace.travel_tips ?? null,
    latitude: hasCoords ? latitude : null,
    longitude: hasCoords ? longitude : null,
    map_url: insertedPlace.map_url ?? null,
    categories: categoryObj
      ? {
          id: categoryObj.id,
          name: categoryObj.name,
          icon: categoryObj.icon ?? null,
          slug: categoryObj.slug,
        }
      : null,
    districts: districtObj
      ? { id: districtObj.id, name: districtObj.name, slug: districtObj.slug }
      : null,
    cover_image_url: placeMediaUrl(insertedPlace.id, imageUrlsToInsert[0]),
    image_count: imageUrlsToInsert.length,
    image_urls: imageUrlsToInsert.map((url) => placeMediaUrl(insertedPlace.id, url)),
  };

  const missingPhotos = requestedPhotos.length - imageUrlsToInsert.length;
  const warning = missingPhotos > 0
    ? `${missingPhotos} ${missingPhotos === 1 ? 'photo could' : 'photos could'} not be saved with this place.`
    : undefined;
  const submittedMedia = mediaSources.map((source) => ({
    ...source,
    url: placeMediaUrl(insertedPlace.id, source.url),
  }));
  return { success: true, submittedPlace, submittedMedia, warning };
}
