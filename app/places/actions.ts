'use server';

import { createSupabaseServerClient, getActiveUser } from '@/lib/supabase/server';
import { allowUserWrite } from '@/lib/security/rate-limit';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { z } from 'zod';
import { revalidatePath, updateTag } from 'next/cache';
import { HERO_SLIDES_TAG } from '@/lib/queries/hero-slides';
import {
  setPlaceHeart,
  isMissingPlaceHeartRpc,
  getPlaceHearts,
  getPlaceReviewMetrics,
  addExtraCommentForPlace,
  deleteExtraCommentForPlace,
} from '@/lib/supabase/interactions';
import { getGoogleAvatar, resolveUserAvatar } from '@/lib/constants/avatars';
import type { PlaceCardData, Review } from '@/lib/types/places';
import { DEFAULT_HIDDEN_SCORE, HIDDEN_SCORE_ERROR, parseHiddenScore } from '@/lib/utils/hidden-score';
import { isWithinNepal } from '@/lib/constants/maps';
import { getMapboxPublicToken } from '@/lib/maps/server';
import { isHttpUrl, parsePostgisPoint } from '@/lib/utils/geo';
import { detectPlatform, parseMediaSources, type MediaSource } from '@/lib/utils/media';
import { placeMediaUrl } from '@/lib/utils/place-media';
import { encodePhoto, maxUploadBytes, videoExtension } from '@/lib/security/upload';

const writeLimit = { success: false, error: 'Please wait before making more changes.' } as const;
const placeSlug = z.string().max(180).regex(/^[a-z0-9_-]+$/i);

const ownerEdit = z.object({
  placeId: z.uuid(),
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().min(1).max(6000),
  category_id: z.uuid().nullable(),
  district_id: z.uuid().nullable(),
  why_special: z.string().max(3000).nullable(),
  best_season: z.string().max(150).nullable(),
  budget: z.string().max(150).nullable(),
  travel_tips: z.string().max(3000).nullable(),
  map_url: z.string().max(2048).nullable(),
  latitude: z.coerce.number().min(-90).max(90).nullable(),
  longitude: z.coerce.number().min(-180).max(180).nullable(),
}).refine(({ longitude, latitude }) => latitude === null && longitude === null ||
  longitude !== null && latitude !== null && isWithinNepal(longitude, latitude));

async function isPublishedPlace(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, id: string) {
  const { data } = await supabase.from('places').select('id').eq('id', id).eq('status', 'APPROVED').is('deleted_at', null).maybeSingle();
  return Boolean(data);
}

export type UpdatedPlace = Omit<z.infer<typeof ownerEdit>, 'placeId'> &
  Pick<PlaceCardData, 'status' | 'categories' | 'districts' | 'cover_image_url' | 'image_urls' | 'image_count'> & { hidden_score?: number };

export interface EditablePlace {
  id: string;
  revision: string;
  name: string;
  status: string;
  description: string | null;
  why_special: string | null;
  category_id: string | null;
  district_id: string | null;
  map_url: string | null;
  coordinates: ReturnType<typeof parsePostgisPoint>;
  budget: string | null;
  best_season: string | null;
  travel_tips: string | null;
  hidden_score: number;
  photos: Array<{ id: string; url: string }>;
  media: MediaSource[];
  mapboxToken?: string;
}

type UpdatePlaceResult =
  | { success: true; message: string; place: UpdatedPlace }
  | { success: false; error: string };

export type HeartActionResult =
  | { success: true; liked: boolean; count: number }
  | { success: false; error: string; requiresAuth?: boolean; reaction?: { liked: boolean; count: number } };

export interface SaveActionResult {
  success: boolean;
  saved?: boolean;
  requiresAuth?: boolean;
  error?: string;
}

export interface ReviewActionResult {
  success: boolean;
  review?: Review;
  average_rating?: number;
  review_count?: number;
  requiresAuth?: boolean;
  error?: string;
}

export interface DeleteCommentResult {
  success: boolean;
  average_rating?: number;
  review_count?: number;
  error?: string;
}

async function readOwnedPlace(placeId: string, userId: string) {
  const { data } = await createSupabaseAdminClient().from('places')
    .select(`id, updated_at, name, status, description, why_special, category_id, district_id, location,
      map_url, budget, best_season, travel_tips, hidden_score, video_url, place_images(id, image_url, sort_order)`)
    .eq('id', placeId).eq('submitted_by', userId).is('deleted_at', null)
    .order('sort_order', { referencedTable: 'place_images', nullsFirst: false })
    .order('id', { referencedTable: 'place_images' }).maybeSingle();
  return data;
}

function editRevision(place: NonNullable<Awaited<ReturnType<typeof readOwnedPlace>>>) {
  return JSON.stringify([place.updated_at, place.status, place.place_images.map(({ id }) => id)]);
}

export async function getEditablePlace(placeId: string): Promise<EditablePlace | null> {
  if (!z.uuid().safeParse(placeId).success) return null;
  const user = await getActiveUser(await createSupabaseServerClient());
  if (!user) return null;
  const place = await readOwnedPlace(placeId, user.id);
  if (!place) return null;
  const { updated_at: updatedAt, location, video_url: videoUrl, place_images: photos, ...details } = place;
  return {
    ...details,
    hidden_score: details.hidden_score ?? DEFAULT_HIDDEN_SCORE,
    revision: JSON.stringify([updatedAt, details.status, photos.map(({ id }) => id)]),
    coordinates: parsePostgisPoint(location),
    photos: photos.map(({ id, image_url }) => ({ id, url: placeMediaUrl(placeId, image_url) })),
    media: parseMediaSources(videoUrl).map((source) => ({ ...source, url: placeMediaUrl(placeId, source.url) })),
    mapboxToken: getMapboxPublicToken(),
  };
}

const editMediaLinks = z.array(z.object({
  url: z.string().trim().refine(isHttpUrl),
  title: z.string().trim().max(150).optional(),
  author: z.string().trim().max(150).optional(),
})).max(12);

export async function updatePlaceAction(formData: FormData): Promise<UpdatePlaceResult> {
  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);

  if (!user) return { success: false, error: 'Sign in to edit your destination.' };
  if (!await allowUserWrite('place-write', user.id)) return writeLimit;
  const read = (key: string) => {
    const value = formData.get(key);
    return typeof value === 'string' ? value.trim() || null : null;
  };
  const parsed = ownerEdit.safeParse({
    placeId: read('placeId'), name: read('name'), description: read('description'),
    category_id: read('category_id'), district_id: read('district_id'), why_special: read('why_special'),
    best_season: read('best_season'), budget: read('budget'), travel_tips: read('travel_tips'),
    map_url: read('map_url'), latitude: read('latitude'), longitude: read('longitude'),
  });
  if (!parsed.success) return { success: false, error: 'Check the destination fields and map coordinates.' };
  const { placeId, latitude, longitude, why_special, ...details } = parsed.data;
  const scoreField = formData.get('hidden_score');
  const hiddenScore = scoreField === null ? undefined : parseHiddenScore(scoreField);
  if (hiddenScore === null) return { success: false, error: HIDDEN_SCORE_ERROR };
  const current = await readOwnedPlace(placeId, user.id);
  const conflict = { success: false, error: 'This place has changed. Reopen the editor to load the latest version.' } as const;
  if (!current) return { success: false, error: 'Your destination could not be loaded.' };
  if (formData.get('revision') !== editRevision(current)) return conflict;

  const photos = formData.getAll('photos');
  const videos = formData.getAll('video_files');
  if (!photos.length || photos.length > 12 || videos.length > 4) {
    return { success: false, error: 'Use 1 to 12 photos and at most 4 new video uploads.' };
  }
  if ([...photos, ...videos].reduce((bytes, item) => bytes + (typeof item === 'string' ? 0 : item.size), 0) > 3_800_000) {
    return { success: false, error: 'Use smaller attachments or share a video link.' };
  }

  const rawLinks = formData.get('media_sources_json');
  let links: unknown;
  try { links = typeof rawLinks === 'string' && rawLinks.length <= 30000 ? JSON.parse(rawLinks) : null; }
  catch { links = null; }
  const validatedLinks = editMediaLinks.safeParse(links);
  if (!validatedLinks.success) return { success: false, error: 'Use valid HTTP or HTTPS links for media sources.' };
  const existingMedia = parseMediaSources(current.video_url);
  const retainedMedia = new Set(formData.getAll('saved_media'));
  const media = existingMedia.filter((_, index) => retainedMedia.has(String(index)));
  if (media.length !== retainedMedia.size || media.length + validatedLinks.data.length + videos.length > 16) {
    return { success: false, error: 'Check the saved media and keep at most 16 videos or links.' };
  }
  media.push(...validatedLinks.data.map((link) => ({ ...link, platform: detectPlatform(link.url) })));

  const preparedPhotos: Array<{ id?: string; image_url: string } | Buffer> = [];
  for (const photo of photos) {
    if (typeof photo !== 'string') {
      const encoded = await encodePhoto(photo);
      if (!encoded || encoded.length > maxUploadBytes) return { success: false, error: 'Choose a valid JPEG, PNG, or WebP photo under 3.5 MB.' };
      preparedPhotos.push(encoded);
    } else if (photo.startsWith('saved-photo:')) {
      const existing = current.place_images.find(({ id }) => id === photo.slice('saved-photo:'.length));
      if (!existing) return conflict;
      preparedPhotos.push({ id: existing.id, image_url: existing.image_url });
    } else if (isHttpUrl(photo)) {
      preparedPhotos.push({ image_url: photo });
    } else {
      return { success: false, error: 'Use a valid HTTP or HTTPS photo link.' };
    }
  }
  const preparedVideos: Array<{ file: File; extension: string }> = [];
  for (const file of videos) {
    const extension = typeof file !== 'string' && await videoExtension(file);
    if (!extension || typeof file === 'string') return { success: false, error: 'Choose a valid MP4, WebM, or MOV video under 3.5 MB.' };
    preparedVideos.push({ file, extension });
  }

  const database = createSupabaseAdminClient();
  const photoStorage = database.storage.from('place-images');
  const videoStorage = database.storage.from('place-videos');
  const uploadedPhotos: string[] = [];
  const uploadedVideos: string[] = [];
  const discard = () => Promise.allSettled([
    ...(uploadedPhotos.length ? [photoStorage.remove(uploadedPhotos)] : []),
    ...(uploadedVideos.length ? [videoStorage.remove(uploadedVideos)] : []),
  ]);
  const savedPhotos: Array<{ id?: string; image_url: string }> = [];
  for (const photo of preparedPhotos) {
    if (!Buffer.isBuffer(photo)) {
      savedPhotos.push(photo);
      continue;
    }
    const key = `${user.id}/${placeId}/${crypto.randomUUID()}.webp`;
    const { error } = await photoStorage.upload(key, photo, { contentType: 'image/webp' });
    if (error) {
      await discard();
      return { success: false, error: 'A photo could not be saved. Try again.' };
    }
    uploadedPhotos.push(key);
    savedPhotos.push({ image_url: photoStorage.getPublicUrl(key).data.publicUrl });
  }
  for (const { file, extension } of preparedVideos) {
    const key = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error } = await videoStorage.upload(key, file, { contentType: file.type });
    if (error) {
      await discard();
      return { success: false, error: 'A video could not be saved. Try again.' };
    }
    uploadedVideos.push(key);
    media.push({ url: videoStorage.getPublicUrl(key).data.publicUrl, platform: 'video', title: file.name.replace(/\.[^.]+$/, '').slice(0, 150) });
  }

  const { data: updated, error: updateError, status: updateStatus } = await database.rpc('edit_place_submission', {
    p_place_id: placeId,
    p_owner: user.id,
    p_updated_at: current.updated_at,
    p_status: current.status,
    p_photo_ids: current.place_images.map(({ id }) => id),
    p_fields: {
      ...details, why_special, hidden_score: hiddenScore ?? current.hidden_score,
      location: latitude === null || longitude === null ? null : `POINT(${longitude} ${latitude})`,
      video_url: media.length ? JSON.stringify(media) : null,
    },
    p_photos: savedPhotos,
  })
    .select('slug, why_special, categories ( id, name, icon, slug ), districts ( id, name, slug )')
    .maybeSingle();

  if (updateError || !updated) {
    if (!updateError || updateError.code === 'P0001') {
      await discard();
      return conflict;
    }
    // Preserve uploads when a transport error leaves the transaction outcome uncertain.
    if (updateStatus >= 400 && updateStatus < 500 && updateError.code !== 'PGRST116') await discard();
    console.error('[updatePlaceAction] Update error:', updateError);
    return { success: false, error: 'Your destination could not be updated.' };
  }

  updateTag(HERO_SLIDES_TAG);
  revalidatePath('/explore');
  revalidatePath(`/places/${updated.slug}`);
  revalidatePath('/');
  revalidatePath('/profile');
  revalidatePath(`/explorers/${user.id}`);
  revalidatePath('/admin', 'layout');

  return {
    success: true,
    message: current.status === 'APPROVED' ? 'Changes saved and sent for re-verification.' : 'Changes saved and sent for review.',
    place: {
      ...details,
      ...(hiddenScore === undefined ? {} : { hidden_score: hiddenScore }),
      status: 'PENDING',
      cover_image_url: placeMediaUrl(placeId, savedPhotos[0].image_url),
      image_count: savedPhotos.length,
      image_urls: savedPhotos.map(({ image_url }) => placeMediaUrl(placeId, image_url)),
      why_special: updated.why_special,
      latitude,
      longitude,
      categories: Array.isArray(updated.categories) ? updated.categories[0] ?? null : updated.categories,
      districts: Array.isArray(updated.districts) ? updated.districts[0] ?? null : updated.districts,
    },
  };
}

export async function setPlaceHeartAction(
  placeId: string,
  liked: boolean,
  slug?: string
): Promise<HeartActionResult> {
  if (!z.uuid().safeParse(placeId).success || typeof liked !== 'boolean') {
    return { success: false, error: 'Missing reaction details.' };
  }

  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);

  if (!user) {
    return { success: false, requiresAuth: true, error: 'Sign in to react with a heart.' };
  }
  if (!await allowUserWrite('place-write', user.id)) return writeLimit;

  const reaction = await setPlaceHeart(placeId, user.id, liked).catch(async (error: unknown) => {
    if (isMissingPlaceHeartRpc(error)) return undefined;
    console.error('[setPlaceHeartAction]', error);
    // A timed-out response may follow a committed write.
    return (await getPlaceHearts([placeId], user.id))[placeId];
  });
  if (reaction && 'unavailable' in reaction) return { success: false, error: 'This destination is unavailable.' };
  if (!reaction || reaction.liked !== liked) {
    return { success: false, error: 'Could not save your reaction. Please try again.', reaction };
  }

  revalidatePath('/');
  revalidatePath('/explore');
  if (placeSlug.safeParse(slug).success) revalidatePath(`/places/${slug}`);

  return { success: true, ...reaction };
}

export async function setPlaceSaveAction(
  placeId: string,
  saved: boolean,
  slug?: string,
): Promise<SaveActionResult> {
  if (!z.uuid().safeParse(placeId).success || typeof saved !== 'boolean') {
    return { success: false, error: 'Missing bookmark details.' };
  }

  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);
  if (!user) return { success: false, requiresAuth: true, error: 'Sign in to save places.' };
  if (!await allowUserWrite('place-write', user.id)) return writeLimit;

  const { data, error } = await createSupabaseAdminClient().rpc('set_place_bookmark', {
    p_place: placeId,
    p_user: user.id,
    p_saved: saved,
  });

  if (error) {
    console.error('[setPlaceSaveAction] Supabase error:', error.message);
    return { success: false, error: 'Could not update your saved places.' };
  }
  if (data === null) return { success: false, error: 'This destination is unavailable.' };

  revalidatePlaceFeedback(slug);
  return { success: true, saved: data };
}

const feedbackTarget = z.object({ placeId: z.uuid(), slug: placeSlug.optional() });

export async function sharePendingPlaceAction(placeId: string, slug: string) {
  const target = feedbackTarget.safeParse({ placeId, slug });
  if (!target.success) return { error: 'This place could not be identified.' };

  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);
  if (!user) return { error: 'Sign in to share your place.' };
  if (!await allowUserWrite('place-write', user.id)) return writeLimit;

  const { data, error } = await createSupabaseAdminClient().from('places')
    .update({ show_pending_details: true })
    .eq('id', target.data.placeId).eq('slug', slug).eq('submitted_by', user.id).eq('status', 'PENDING')
    .is('deleted_at', null)
    .select('id').maybeSingle();

  if (error || !data) return { error: 'Only the author can share a place that is pending verification.' };

  updateTag(HERO_SLIDES_TAG);
  revalidatePlaceFeedback(slug);
  revalidatePath(`/explorers/${user.id}`);
  return { success: true };
}

const placeFeedback = z.discriminatedUnion('type', [
  feedbackTarget.extend({ type: z.literal('rating'), rating: z.number().int().min(1).max(5) }),
  feedbackTarget.extend({ type: z.literal('comment'), comment: z.string().trim().min(1).max(4000) }),
]);

export async function submitPlaceReviewAction(input: z.input<typeof placeFeedback>): Promise<ReviewActionResult> {
  const values = placeFeedback.safeParse(input);
  if (!values.success) return { success: false, error: 'Check your rating or comment.' };

  const { placeId, slug } = values.data;
  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);
  if (!user) {
    return { success: false, requiresAuth: true, error: 'Please sign in to rate or leave a comment.' };
  }
  if (!await allowUserWrite('place-write', user.id)) return writeLimit;
  if (!await isPublishedPlace(supabase, placeId)) {
    return { success: false, error: 'This destination is unavailable.' };
  }

  const db = createSupabaseAdminClient();
  const { data: profile } = await db.from('profiles')
    .select('username, full_name, avatar_url').eq('id', user.id).maybeSingle();
  const username = profile?.username ?? 'traveler';
  const full_name = profile?.full_name ?? username;
  const { avatarUrl } = resolveUserAvatar(profile?.avatar_url, getGoogleAvatar(user));
  const profiles = { username, full_name, avatar_url: avatarUrl };

  if (values.data.type === 'rating') {
    const { data, error } = await db.from('reviews')
      .upsert({
        place_id: placeId,
        user_id: user.id,
        rating: values.data.rating,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'place_id,user_id' })
      .select('id, place_id, user_id, rating, comment, created_at')
      .single();

    if (error || !data) {
      console.error('[submitPlaceReviewAction] rating error:', error?.message);
      return { success: false, error: 'Could not save your rating. Please try again.' };
    }

    const metrics = await getPlaceReviewMetrics(placeId);
    revalidatePlaceFeedback(slug);
    return { success: true, review: { ...data, source: 'review', profiles }, ...metrics };
  }

  const entry = {
    id: crypto.randomUUID(),
    place_id: placeId,
    user_id: user.id,
    comment: values.data.comment,
    created_at: new Date().toISOString(),
  };

  const saved = await addExtraCommentForPlace({ ...entry, ...profiles, rating: null });
  if (!saved) return { success: false, error: 'Could not post your comment. Please try again.' };

  revalidatePlaceFeedback(slug);
  return { success: true, review: { ...entry, rating: 0, source: 'comment', profiles } };
}

function revalidatePlaceFeedback(slug?: string) {
  revalidatePath('/');
  revalidatePath('/explore');
  revalidatePath('/profile');
  if (placeSlug.safeParse(slug).success) revalidatePath(`/places/${slug}`);
}

/**
 * Delete own review or follow-up comment (or admin delete).
 */
export async function deletePlaceCommentAction(input: {
  placeId: string;
  commentId: string;
  source?: 'review' | 'comment';
  slug?: string;
}): Promise<DeleteCommentResult> {
  const target = z.object({
    placeId: z.uuid(),
    commentId: z.string().max(80),
    source: z.enum(['review', 'comment']).default('review'),
    slug: placeSlug.optional(),
  }).safeParse(input);
  if (!target.success) return { success: false, error: 'Missing identifiers.' };
  const { placeId, commentId, source, slug } = target.data;
  const commentIdSchema = source === 'comment' ? z.union([z.uuid(), z.string().max(80).regex(/^c_\d+_[a-z0-9]+$/)]) : z.uuid();
  if (!commentIdSchema.safeParse(commentId).success) {
    return { success: false, error: 'Missing identifiers.' };
  }

  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);

  if (!user) {
    return { success: false, error: 'Sign in required.' };
  }
  if (!await allowUserWrite('place-write', user.id)) return writeLimit;

  const userId = user.id;

  if (source === 'comment') {
    const res = await deleteExtraCommentForPlace(placeId, commentId, userId);
    if (!res.deleted) {
      return { success: false, error: 'Could not delete comment.' };
    }
    revalidatePlaceFeedback(slug);
    return { success: true };
  }

  const dbClient = createSupabaseAdminClient();
  const { data: revRow } = await dbClient
    .from('reviews')
    .select('id, user_id')
    .eq('id', commentId)
    .eq('place_id', placeId)
    .maybeSingle();

  if (!revRow) {
    return { success: false, error: 'Review not found.' };
  }

  if (revRow.user_id !== userId) {
    return { success: false, error: 'You can only delete your own review.' };
  }

  const { error: delErr } = await dbClient.from('reviews').delete().eq('id', commentId).eq('place_id', placeId).eq('user_id', userId);
  if (delErr) {
    return { success: false, error: 'Failed to delete review.' };
  }

  const metrics = await getPlaceReviewMetrics(placeId);

  revalidatePlaceFeedback(slug);
  return { success: true, ...metrics };
}
