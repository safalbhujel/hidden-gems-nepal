// lib/supabase/interactions.ts
// Server-only helpers for place reactions, comments, and reading rating totals.

import { cache } from 'react';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const BUCKET = 'place-videos';
const HEARTS_OBJECT_PATH = '_system/place_hearts.json';
const COMMENTS_PREFIX = '_system/comments';
const COMMENT_COUNTS_PATH = '_system/comment_counts.json';
const CACHE_TTL_MS = 15000;

export interface ExtraPlaceComment {
  id: string;
  place_id: string;
  user_id: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  rating: number | null;
  comment: string;
  created_at: string;
}

interface PlaceHeart {
  liked: boolean;
  count: number;
}

type PlaceHearts = Partial<Record<string, PlaceHeart>>;
type CommentCountsIndex = Record<string, number>;

let importingHearts: Promise<void> | undefined;
let commentCountsMemCache: { data: CommentCountsIndex; expiresAt: number } | null = null;

async function downloadJsonObject<T>(path: string, fallback: T): Promise<T> {
  try {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase.storage.from(BUCKET).download(path);
    if (error || !data) {
      return fallback;
    }
    const text = await data.text();
    const parsed = JSON.parse(text);
    return (parsed ?? fallback) as T;
  } catch {
    return fallback;
  }
}

async function uploadJsonObject(path: string, payload: unknown): Promise<boolean> {
  const supabase = createSupabaseAdminClient();
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, {
    contentType: 'application/json',
    upsert: true,
    cacheControl: '0',
  });
  if (error) {
    console.error(`[interactions] Failed to write ${path}:`, error.message);
    return false;
  }
  return true;
}

async function importLegacyHearts(supabase: ReturnType<typeof createSupabaseAdminClient>) {
  const { data, error } = await supabase.storage.from(BUCKET).download(HEARTS_OBJECT_PATH);
  const code = error && 'code' in error ? error.code : undefined;
  const missing = code === 'NoSuchKey' || code === 'not_found' ||
    (!code && (error?.status === 404 || error?.statusCode === '404'));
  if (error && !missing) throw new Error('Could not read the legacy place reactions', { cause: error });
  if (!data && !missing) throw new Error('Missing legacy place reaction download');

  const hearts = data ? z.record(z.uuid(), z.array(z.uuid())).parse(JSON.parse(await data.text())) : {};
  const imported = await supabase.rpc('import_place_hearts', { p_hearts: hearts });
  if (imported.error) throw new Error('Could not import legacy place reactions', { cause: imported.error });
}

async function withImportedHearts<T extends object>(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  readOrWrite: () => PromiseLike<{ data: T | null; error: unknown }>,
): Promise<T> {
  const result = await readOrWrite();
  if (result.error) throw new Error('Place reaction request failed', { cause: result.error });
  if (result.data !== null) return result.data;

  importingHearts ??= importLegacyHearts(supabase).finally(() => { importingHearts = undefined; });
  await importingHearts;
  const retry = await readOrWrite();
  if (retry.error || retry.data === null) {
    throw new Error('Place reaction request failed after import', { cause: retry.error });
  }
  return retry.data;
}

export function isMissingPlaceHeartRpc(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === 'PGRST202';
}

export async function getPlaceHearts(placeIds: string[], userId: string | null): Promise<PlaceHearts> {
  if (!placeIds.length) return {};
  try {
    const supabase = createSupabaseAdminClient();
    return await withImportedHearts<PlaceHearts>(supabase, () =>
      supabase.rpc('get_place_hearts', { p_places: placeIds, p_user: userId })
    );
  } catch (error) {
    if (isMissingPlaceHeartRpc(error)) {
      console.warn('[getPlaceHearts] Supabase reaction functions are unavailable. Check migration 20261228124038.');
    } else {
      console.error('[getPlaceHearts]', error);
    }
    return {};
  }
}

export async function setPlaceHeart(placeId: string, userId: string, liked: boolean): Promise<PlaceHeart | { unavailable: true }> {
  const supabase = createSupabaseAdminClient();
  return withImportedHearts<PlaceHeart | { unavailable: true }>(supabase, () =>
    supabase.rpc('set_place_heart', { p_place: placeId, p_user: userId, p_liked: liked })
  );
}

export const getExtraCommentCounts = cache(async (): Promise<CommentCountsIndex> => {
  const now = Date.now();
  const stored = commentCountsMemCache && Date.now() < commentCountsMemCache.expiresAt
    ? Promise.resolve(commentCountsMemCache.data)
    : downloadJsonObject<CommentCountsIndex>(COMMENT_COUNTS_PATH, {});
  const [counts, removals] = await Promise.all([stored, createSupabaseAdminClient().rpc('ops_removed_comment_counts')]);
  if (!commentCountsMemCache || now >= commentCountsMemCache.expiresAt) {
    commentCountsMemCache = { data: counts, expiresAt: now + CACHE_TTL_MS };
  }
  if (removals.error) return {};
  return Object.fromEntries(Object.entries(counts).map(([id, count]) => [id, Math.max(0, count - (removals.data?.[id] ?? 0))]));
});

async function readStoredComments(placeId: string): Promise<ExtraPlaceComment[]> {
  const list = await downloadJsonObject<ExtraPlaceComment[]>(
    `${COMMENTS_PREFIX}/${placeId}.json`,
    []
  );
  return Array.isArray(list) ? list : [];
}

export async function getExtraCommentsForPlace(placeId: string): Promise<ExtraPlaceComment[]> {
  const [list, removals] = await Promise.all([
    readStoredComments(placeId),
    createSupabaseAdminClient().rpc('ops_removed_comment_ids', { p_place: placeId }),
  ]);
  if (removals.error) return [];
  const hidden = new Set<string>(removals.data ?? []);
  return list.filter((comment) => !hidden.has(comment.id));
}

export async function addExtraCommentForPlace(
  commentItem: ExtraPlaceComment
): Promise<boolean> {
  const path = `${COMMENTS_PREFIX}/${commentItem.place_id}.json`;
  const existing = await readStoredComments(commentItem.place_id);
  const updated = [commentItem, ...existing];
  const savedList = await uploadJsonObject(path, updated);
  if (!savedList) return false;

  const freshCounts = await downloadJsonObject<CommentCountsIndex>(COMMENT_COUNTS_PATH, {});
  const counts = { ...freshCounts, [commentItem.place_id]: updated.length };
  await uploadJsonObject(COMMENT_COUNTS_PATH, counts);
  commentCountsMemCache = { data: counts, expiresAt: Date.now() + CACHE_TTL_MS };
  return true;
}

export async function deleteExtraCommentForPlace(
  placeId: string,
  commentId: string,
  userId: string
): Promise<{ deleted: boolean; remainingCount: number }> {
  const path = `${COMMENTS_PREFIX}/${placeId}.json`;
  const [existing, removals] = await Promise.all([
    readStoredComments(placeId),
    createSupabaseAdminClient().rpc('ops_removed_comment_ids', { p_place: placeId }),
  ]);
  if (removals.error || removals.data?.includes(commentId)) return { deleted: false, remainingCount: existing.length };
  const target = existing.find((c) => c.id === commentId);
  if (!target) {
    return { deleted: false, remainingCount: existing.length };
  }
  if (target.user_id !== userId) {
    return { deleted: false, remainingCount: existing.length };
  }

  const updated = existing.filter((c) => c.id !== commentId);
  const ok = await uploadJsonObject(path, updated);
  if (!ok) {
    return { deleted: false, remainingCount: existing.length };
  }

  const freshCounts = await downloadJsonObject<CommentCountsIndex>(COMMENT_COUNTS_PATH, {});
  const counts = { ...freshCounts, [placeId]: updated.length };
  await uploadJsonObject(COMMENT_COUNTS_PATH, counts);
  commentCountsMemCache = { data: counts, expiresAt: Date.now() + CACHE_TTL_MS };
  return { deleted: true, remainingCount: updated.length };
}

export async function getPlaceReviewMetrics(placeId: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.from('places')
    .select('average_rating, review_count').eq('id', placeId).maybeSingle();

  if (error) console.error('[getPlaceReviewMetrics] Query error:', error.message);
  return data ? { average_rating: Number(data.average_rating), review_count: Number(data.review_count) } : undefined;
}
