import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { HeartActionResult } from '@/app/places/actions';

type Heart = { liked: boolean; count: number };
type Snapshot = Heart & { pending: boolean };
type SaveHeart = (liked: boolean) => Promise<HeartActionResult>;
type HeartError = Extract<HeartActionResult, { success: false }>;

interface Reaction {
  snapshot: Snapshot | null;
  listeners: Set<() => void>;
}

const reactions = new Map<string, Reaction>();
const serverSnapshot = () => null;

function getReaction(key: string): Reaction {
  const existing = reactions.get(key);
  if (existing) return existing;
  const reaction = { snapshot: null, listeners: new Set<() => void>() };
  reactions.set(key, reaction);
  return reaction;
}

function publish(reaction: Reaction, snapshot: Snapshot) {
  reaction.snapshot = snapshot;
  reaction.listeners.forEach((listener) => listener());
}

function discardUnusedReaction(key: string, reaction: Reaction) {
  if (!reaction.listeners.size && !reaction.snapshot?.pending) reactions.delete(key);
}

function pendingHeart(confirmed: Heart, liked: boolean): Snapshot {
  return { liked, count: Math.max(0, confirmed.count + Number(liked) - Number(confirmed.liked)), pending: true };
}

export function usePlaceHeart(placeId: string, userId: string | null | undefined, initialCount?: number, initialLiked = false) {
  const key = `${userId ?? ''}:${placeId}`;
  const subscribe = useCallback((listener: () => void) => {
    const reaction = getReaction(key);
    reaction.listeners.add(listener);
    return () => {
      reaction.listeners.delete(listener);
      discardUnusedReaction(key, reaction);
    };
  }, [key]);
  const getSnapshot = useCallback(() => reactions.get(key)?.snapshot ?? null, [key]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, serverSnapshot);
  const previous = useRef({ key, count: initialCount, liked: initialLiked });

  useEffect(() => {
    const updated = previous.current.key === key &&
      (previous.current.count !== initialCount || previous.current.liked !== initialLiked);
    previous.current = { key, count: initialCount, liked: initialLiked };
    const reaction = reactions.get(key);
    const current = reaction?.snapshot;
    if (updated && initialCount !== undefined && reaction && current && !current.pending &&
      (current.count !== initialCount || current.liked !== initialLiked)) {
      publish(reaction, { count: initialCount, liked: initialLiked, pending: false });
    }
  }, [key, initialCount, initialLiked]);

  async function toggle(save: SaveHeart, onError: (error: HeartError) => void) {
    const reaction = getReaction(key);
    const current = reaction.snapshot ?? (initialCount === undefined ? null : { count: initialCount, liked: initialLiked });
    if (!current) return;

    publish(reaction, pendingHeart(current, !current.liked));
    if ('pending' in current && current.pending) return;

    let confirmed: Heart = current;
    const unreachable: HeartError = { success: false, error: 'Your reaction could not be saved. Please try again.' };

    // Each place has one writer. Taps during a save only change the latest intended state.
    while (reaction.snapshot?.pending) {
      const requested = reaction.snapshot.liked;
      const result = await save(requested).catch(() => reaction.snapshot?.liked === requested
        ? save(requested).catch(() => unreachable)
        : unreachable);
      if (result.success) confirmed = { liked: result.liked, count: result.count };
      else if (result.reaction) confirmed = result.reaction;

      const desired = reaction.snapshot.liked;
      if (desired === requested || (!result.success && result.requiresAuth)) {
        publish(reaction, { ...confirmed, pending: false });
        discardUnusedReaction(key, reaction);
        if (!result.success) onError(result);
        return;
      }
      publish(reaction, pendingHeart(confirmed, desired));
    }
  }

  return {
    liked: snapshot?.liked ?? initialLiked,
    count: snapshot?.count ?? initialCount,
    pending: snapshot?.pending ?? false,
    toggle,
  };
}
