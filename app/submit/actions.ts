'use server';

import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { detectPlatform, type MediaSource } from '@/lib/utils/media';
import { placeMediaUrl } from '@/lib/utils/place-media';
import { DEFAULT_HIDDEN_SCORE, HIDDEN_SCORE_ERROR, parseHiddenScore } from '@/lib/utils/hidden-score';
import { isHttpUrl } from '@/lib/utils/geo';
import { isWithinNepal } from '@/lib/constants/maps';
import type { PlaceCardData } from '@/lib/types/places';

export interface SubmitPlaceState {
  error?: string;
  success?: boolean;
  warning?: string;
  submittedPlace?: PlaceCardData;
}

export async function submitPlace(formData: FormData): Promise<SubmitPlaceState> {
  const supabase = await createSupabaseServerClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'You must be logged in to submit a hidden gem.' };
  }

  const name = formData.get('name')?.toString().trim();
  const category_id = formData.get('category_id')?.toString() || null;
  const district_id = formData.get('district_id')?.toString() || null;
  const description = formData.get('description')?.toString().trim();
  const why_special = formData.get('why_special')?.toString().trim();
  const address = formData.get('address')?.toString().trim() || null;
  const latStr = formData.get('latitude')?.toString();
  const lngStr = formData.get('longitude')?.toString();
  const budget = formData.get('budget')?.toString() || null;
  const best_season = formData.get('best_season')?.toString().trim() || null;
  const travel_tips = formData.get('travel_tips')?.toString().trim() || null;
  const scoreField = formData.get('hidden_score');
  const hiddenScore = scoreField === null ? DEFAULT_HIDDEN_SCORE : parseHiddenScore(scoreField);

  if (hiddenScore === null) return { error: HIDDEN_SCORE_ERROR };

  if (!name || !description || !why_special) {
    return { error: 'Please fill in all required fields (Name, Description, Why Special).' };
  }

  const latitude = latStr ? parseFloat(latStr) : null;
  const longitude = lngStr ? parseFloat(lngStr) : null;
  const hasCoords =
    latitude !== null &&
    longitude !== null &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  if ((latStr || lngStr) && (!hasCoords || !isWithinNepal(longitude, latitude))) {
    return { error: 'Choose a valid map location within Nepal.' };
  }

  // Generate URL slug from name
  const slugBase = name
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const slug = `${slugBase || 'hidden-gem'}-${Math.random().toString(36).substring(2, 7)}`;

  // PostGIS geography point — stored in `location` column (`places` has no lat/lng columns)
  const location = hasCoords ? `POINT(${longitude} ${latitude})` : null;

  // ── Parse media sources (social media links, reels, shorts, posts) ────────
  const mediaSourcesRaw = formData.get('media_sources_json')?.toString();
  let mediaSources: MediaSource[] = [];
  if (mediaSourcesRaw) {
    try {
      const parsed = JSON.parse(mediaSourcesRaw);
      if (Array.isArray(parsed)) {
        mediaSources = parsed
          .filter((item) => item && typeof item.url === 'string' && item.url.trim())
          .map((item) => ({
            url: item.url.trim(),
            platform: item.platform || detectPlatform(item.url),
            title: item.title?.trim() || undefined,
            author: item.author?.trim() || undefined,
          }));
      }
    } catch (e) {
      console.warn('[submitPlace] Failed to parse media_sources_json:', e);
    }
  }

  const dbClient = createSupabaseAdminClient();

  // ── Handle uploaded video files ──────────────────────────────────────────
  const videoFiles = formData.getAll('video_files') as File[];
  for (const videoFile of videoFiles) {
    if (videoFile && typeof videoFile.size === 'number' && videoFile.size > 0) {
      try {
        const fileExt = videoFile.name.split('.').pop() || 'mp4';
        const cleanName = `${user.id}/${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${fileExt}`;
        const { error: uploadErr } = await dbClient.storage
          .from('place-videos')
          .upload(cleanName, videoFile, {
            contentType: videoFile.type || 'video/mp4',
            upsert: true,
          });

        if (!uploadErr) {
          const { data: pubData } = dbClient.storage
            .from('place-videos')
            .getPublicUrl(cleanName);
          if (pubData?.publicUrl) {
            mediaSources.push({
              url: pubData.publicUrl,
              platform: 'video',
              title: videoFile.name.replace(/\.[^/.]+$/, ''),
            });
          }
        } else {
          console.error('[submitPlace] Error uploading video file:', uploadErr);
        }
      } catch (err) {
        console.error('[submitPlace] Video upload exception:', err);
      }
    }
  }

  const video_url = mediaSources.length > 0 ? JSON.stringify(mediaSources) : null;

  // ── Insert place record into database ─────────────────────────────────────
  const { data: insertedPlace, error: insertError } = await dbClient
    .from('places')
    .insert({
      name,
      slug,
      description,
      why_special,
      category_id,
      district_id,
      submitted_by: user.id,
      location,
      map_url: address,
      video_url,
      budget,
      best_season,
      travel_tips,
      status: 'PENDING',
      hidden_score: hiddenScore,
    })
    .select(
      `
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
      districts ( id, name, slug )
    `
    )
    .single();

  if (insertError || !insertedPlace) {
    console.error('[submitPlace] Error inserting place:', insertError);
    return { error: insertError?.message || 'Failed to submit place. Please try again.' };
  }

  // ── Handle images: both uploaded files and pasted image URLs ──────────────
  let photos = formData.getAll('photos');
  if (photos.length === 0) {
    const legacyFiles = formData.getAll('image_files');
    const legacyUrls: string[] = [];
    try {
      const storedUrls: unknown = JSON.parse(formData.get('image_urls_json')?.toString() ?? '[]');
      if (Array.isArray(storedUrls)) legacyUrls.push(...storedUrls.filter((url): url is string => typeof url === 'string'));
    } catch (e) {
      console.warn('[submitPlace] Failed to parse image_urls_json:', e);
    }
    photos = [...legacyUrls, ...legacyFiles];
  }

  const imageUrlsToInsert: string[] = [];
  const requestedPhotos = photos.filter((photo) => typeof photo === 'string' ? photo.trim() !== '' : photo.size > 0);
  for (const photo of requestedPhotos) {
    if (typeof photo === 'string') {
      if (isHttpUrl(photo.trim())) imageUrlsToInsert.push(photo.trim());
    } else if (!photo.type || photo.type.startsWith('image/')) {
      try {
        const fileExt = photo.name.split('.').pop()?.replace(/[^a-z0-9]/gi, '') || 'jpg';
        const cleanName = `${user.id}/${insertedPlace.id}/${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${fileExt}`;
        const { error: uploadErr } = await dbClient.storage
          .from('place-images')
          .upload(cleanName, photo, {
            contentType: photo.type || 'image/jpeg',
          });

        if (!uploadErr) {
          const { data: pubData } = dbClient.storage
            .from('place-images')
            .getPublicUrl(cleanName);
          if (pubData?.publicUrl) {
            imageUrlsToInsert.push(pubData.publicUrl);
          }
        } else {
          console.error('[submitPlace] Error uploading image:', uploadErr);
        }
      } catch (err) {
        console.error('[submitPlace] Image upload exception:', err);
      }
    }
  }

  if (imageUrlsToInsert.length > 0) {
    const imageRows = imageUrlsToInsert.map((url, index) => ({
      place_id: insertedPlace.id,
      image_url: url,
      sort_order: index + 1,
    }));

    const { error: imgInsertErr } = await dbClient.from('place_images').insert(imageRows);
    if (imgInsertErr) {
      console.error('[submitPlace] Error saving place_images:', imgInsertErr);
      imageUrlsToInsert.length = 0;
    }
  }

  revalidatePath('/explore');
  revalidatePath('/');
  revalidatePath('/profile');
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
    cover_image_url: imageUrlsToInsert[0] ? placeMediaUrl(insertedPlace.id, imageUrlsToInsert[0]) : null,
    image_count: imageUrlsToInsert.length,
    image_urls: imageUrlsToInsert.map((url) => placeMediaUrl(insertedPlace.id, url)),
  };

  const missingPhotos = requestedPhotos.length - imageUrlsToInsert.length;
  const warning = missingPhotos > 0
    ? `${missingPhotos} ${missingPhotos === 1 ? 'photo could' : 'photos could'} not be saved with this place.`
    : undefined;
  return { success: true, submittedPlace, warning };
}
