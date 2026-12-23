'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Heart, Bookmark } from 'lucide-react';
import { setPlaceSaveAction, togglePlaceHeartAction } from '@/app/places/actions';
import { cn } from '@/lib/utils';
import { useActionFeedback } from '@/components/layout/action-feedback';

interface HeartReactButtonProps {
  placeId: string;
  placeSlug?: string;
  initialCount?: number;
  initialLiked?: boolean;
  userId?: string | null;
  size?: 'sm' | 'md';
  showLabel?: boolean;
  className?: string;
  onChange?: (liked: boolean, count: number) => void;
}

export function HeartReactButton({
  placeId,
  placeSlug,
  initialCount = 0,
  initialLiked = false,
  userId,
  size = 'sm',
  showLabel = false,
  className,
  onChange,
}: HeartReactButtonProps) {
  const router = useRouter();
  const report = useActionFeedback();
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [burstKey, setBurstKey] = useState(0);
  const [isPending, startTransition] = useTransition();

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPending) return;

    if (!userId) {
      const dest = placeSlug ? `/places/${placeSlug}` : '/explore';
      router.push(`/login?redirectedFrom=${encodeURIComponent(dest)}`);
      return;
    }

    const nextLiked = !liked;
    const nextCount = Math.max(0, count + (nextLiked ? 1 : -1));
    setLiked(nextLiked);
    setCount(nextCount);
    if (nextLiked) {
      setBurstKey((k) => k + 1);
    }
    onChange?.(nextLiked, nextCount);

    startTransition(async () => {
      const res = await togglePlaceHeartAction(placeId, placeSlug).catch(() => null);
      if (!res?.success) {
        setLiked(liked);
        setCount(count);
        onChange?.(liked, count);
        if (res?.requiresAuth) {
          const dest = placeSlug ? `/places/${placeSlug}` : '/explore';
          router.push(`/login?redirectedFrom=${encodeURIComponent(dest)}`);
        } else {
          report('error', res?.error || 'Your reaction could not be saved. Please try again.');
        }
      } else if (typeof res.liked === 'boolean' && typeof res.count === 'number') {
        setLiked(res.liked);
        setCount(res.count);
        onChange?.(res.liked, res.count);
        report('success', res.liked ? 'Heart added.' : 'Heart removed.');
      }
    });
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      aria-pressed={liked}
      aria-label={liked ? 'Remove heart reaction' : 'React with heart'}
      title={userId ? (liked ? 'Liked' : 'Love this spot') : 'Sign in to react'}
      className={cn(
        'relative inline-flex items-center justify-center gap-1.5 rounded-full border font-semibold transition-[scale,background-color,border-color,color] duration-150 motion-safe:active:scale-[0.98] cursor-pointer select-none',
        size === 'sm' ? 'h-11 min-w-12 px-2.5 text-xs' : 'h-11 px-4 text-sm',
        liked
          ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          : 'border-border/80 bg-background/80 text-muted-foreground hover:border-rose-400/60 hover:text-rose-700 dark:hover:text-rose-300',
        className
      )}
    >
      <span className="relative inline-flex items-center justify-center">
        {burstKey > 0 && liked && (
          <span
            key={burstKey}
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-rose-500 animate-ring-burst"
            aria-hidden="true"
          />
        )}
        <Heart
          aria-hidden="true"
          key={`icon-${burstKey}`}
          className={cn(
            size === 'sm' ? 'size-4' : 'size-5',
            liked && 'fill-current animate-heart-pop'
          )}
          strokeWidth={1.9}
        />
      </span>
      <span className="tabular-nums font-bold">{count}</span>
      {showLabel && <span>{liked ? 'Loved' : 'Love'}</span>}
    </button>
  );
}

interface SaveBookmarkButtonProps {
  placeId: string;
  placeName: string;
  placeSlug?: string;
  initialSaved?: boolean;
  userId?: string | null;
  size?: 'sm' | 'md' | 'full';
  showLabel?: boolean;
  className?: string;
  onChange?: (saved: boolean) => void;
}

export function SaveBookmarkButton({
  placeId,
  placeName,
  placeSlug,
  initialSaved = false,
  userId,
  size = 'sm',
  showLabel = true,
  className,
  onChange,
}: SaveBookmarkButtonProps) {
  const router = useRouter();
  const report = useActionFeedback();
  const [saved, setSaved] = useState(initialSaved);
  const [confirmed, setConfirmed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPending) return;

    if (!userId) {
      const dest = placeSlug ? `/places/${placeSlug}` : '/explore';
      router.push(`/login?redirectedFrom=${encodeURIComponent(dest)}`);
      return;
    }

    const nextSaved = !saved;
    setConfirmed(false);
    setSaved(nextSaved);
    onChange?.(nextSaved);

    startTransition(async () => {
      const res = await setPlaceSaveAction(placeId, nextSaved, placeSlug).catch(() => null);
      if (!res?.success) {
        setSaved(saved);
        onChange?.(saved);
        if (res?.requiresAuth) {
          const dest = placeSlug ? `/places/${placeSlug}` : '/explore';
          router.push(`/login?redirectedFrom=${encodeURIComponent(dest)}`);
        } else {
          report('error', res?.error || 'Your saved places could not be updated. Please try again.');
        }
      } else if (typeof res.saved === 'boolean') {
        setSaved(res.saved);
        setConfirmed(res.saved);
        onChange?.(res.saved);
        report('success', res.saved ? 'Added to your saved places.' : 'Removed from your saved places.');
      }
    });
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isPending}
      aria-busy={isPending}
      aria-pressed={saved}
      aria-label={saved ? `Remove ${placeName} from saved places` : `Save ${placeName}`}
      title={userId ? (saved ? 'Saved in your list' : 'Save spot for later') : 'Sign in to save'}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-xl border font-semibold transition-[scale,background-color,border-color,color] duration-150 motion-safe:active:scale-[0.98] cursor-pointer select-none',
        size === 'sm' && 'h-11 px-2.5 text-xs',
        size === 'md' && 'h-11 px-4 text-sm',
        size === 'full' && 'h-11 w-full px-4 text-sm',
        !showLabel && 'size-11 p-0',
        saved
          ? 'border-primary/50 bg-primary/15 text-primary-ink'
          : 'border-border/80 bg-background/85 text-foreground hover:border-primary/60 hover:bg-primary/8 hover:text-primary-ink',
        className
      )}
    >
      <Bookmark
        aria-hidden="true"
        className={cn(
          'size-[1.15rem]',
          saved && 'fill-current',
          confirmed && 'action-confirm-pulse'
        )}
        strokeWidth={1.9}
      />
      {showLabel && <span>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  );
}
