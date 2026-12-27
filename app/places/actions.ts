'use server';

import { createSupabaseServerClient, getActiveUser } from '@/lib/supabase/server';
import { allowUserWrite } from '@/lib/security/rate-limit';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { z } from 'zod';
import { revalidatePath, updateTag } from 'next/cache';
import { HERO_SLIDES_TAG } from '@/lib/queries/hero-slides';
import {
  toggleHeartInStore,
  getPlaceReviewMetrics,
  addExtraCommentForPlace,
  deleteExtraCommentForPlace,
} from '@/lib/supabase/interactions';
import { getGoogleAvatar, resolveUserAvatar } from '@/lib/constants/avatars';
import type { PlaceCardData, Review } from '@/lib/types/places';
import { HIDDEN_SCORE_ERROR, parseHiddenScore } from '@/lib/utils/hidden-score';
import { isWithinNepal } from '@/lib/constants/maps';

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
  Pick<PlaceCardData, 'status' | 'categories' | 'districts'> & { hidden_score?: number };

type UpdatePlaceResult =
  | { success: true; message: string; place: UpdatedPlace }
  | { success: false; error: string };

export interface HeartActionResult {
  success: boolean;
  liked?: boolean;
  count?: number;
  requiresAuth?: boolean;
  error?: string;
}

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
  const status = 'PENDING';
  const score = hiddenScore === undefined ? {} : { hidden_score: hiddenScore };

  const { data: updated, error: updateError } = await createSupabaseAdminClient()
    .from('places')
    .update({
      ...details,
      ...score,
      ...(why_special === null ? {} : { why_special }),
      status,
      updated_at: new Date().toISOString(),
      location: latitude === null || longitude === null ? null : `POINT(${longitude} ${latitude})`,
    })
    .eq('id', placeId)
    .eq('submitted_by', user.id)
    .is('deleted_at', null)
    .select('slug, why_special, categories ( id, name, icon, slug ), districts ( id, name, slug )')
    .maybeSingle();

  if (updateError || !updated) {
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
    message: 'Place details updated and sent for review.',
    place: {
      ...details,
      ...score,
      status,
      why_special: updated.why_special,
      latitude,
      longitude,
      categories: Array.isArray(updated.categories) ? updated.categories[0] ?? null : updated.categories,
      districts: Array.isArray(updated.districts) ? updated.districts[0] ?? null : updated.districts,
    },
  };
}

/**
 * Toggle a heart reaction for the signed-in user on a place.
 */
export async function togglePlaceHeartAction(
  placeId: string,
  slug?: string
): Promise<HeartActionResult> {
  if (!z.uuid().safeParse(placeId).success) {
    return { success: false, error: 'Missing place ID.' };
  }

  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);

  if (!user) {
    return { success: false, requiresAuth: true, error: 'Sign in to react with a heart.' };
  }
  if (!await allowUserWrite('place-write', user.id)) return writeLimit;
  if (!await isPublishedPlace(supabase, placeId)) return { success: false, error: 'This destination is unavailable.' };

  const res = await toggleHeartInStore(placeId, user.id);
  if (!res.ok) {
    return { success: false, error: 'Could not save your reaction. Please try again.' };
  }

  revalidatePath('/');
  revalidatePath('/explore');
  if (placeSlug.safeParse(slug).success) revalidatePath(`/places/${slug}`);

  return {
    success: true,
    liked: res.liked,
    count: res.count,
  };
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
