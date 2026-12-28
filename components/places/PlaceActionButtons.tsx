'use client';

import { startTransition, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Heart, Bookmark } from 'lucide-react';
import { setPlaceHeartAction, setPlaceSaveAction } from '@/app/places/actions';
import { cn } from '@/lib/utils';
import { useActionFeedback } from '@/components/layout/action-feedback';
import { usePlaceHeart } from './use-place-heart';
import heartStyles from './heart-reaction.module.css';

interface HeartReactButtonProps {
  placeId: string;
  placeSlug?: string;
  initialCount?: number;
  initialLiked?: boolean;
  userId?: string | null;
  size?: 'sm' | 'md';
  showLabel?: boolean;
  className?: string;
}

export function HeartReactButton({
  placeId,
  placeSlug,
  initialCount,
  initialLiked = false,
  userId,
  size = 'sm',
  showLabel = false,
  className,
}: HeartReactButtonProps) {
  const router = useRouter();
  const report = useActionFeedback();
  const { liked, count, pending, toggle } = usePlaceHeart(placeId, userId, initialCount, initialLiked);
  const unavailable = count === undefined;
  const signIn = () => {
    const dest = placeSlug ? `/places/${placeSlug}` : '/explore';
    router.push(`/login?redirectedFrom=${encodeURIComponent(dest)}`);
  };

  const handleToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!userId) {
      signIn();
      return;
    }

    startTransition(() => toggle(
      (nextLiked) => setPlaceHeartAction(placeId, nextLiked, placeSlug),
      (error) => error.requiresAuth ? signIn() : report('error', error.error),
    ));
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={Boolean(userId) && unavailable}
      aria-busy={pending}
      aria-pressed={liked}
      aria-label="Like this place"
      title={!userId ? 'Sign in to react' : unavailable ? 'Reactions are temporarily unavailable' : liked ? 'Unlike this place' : 'Like this place'}
      className={cn(
        'relative inline-flex items-center justify-center gap-1.5 rounded-full border font-semibold transition-[scale,background-color,border-color,color] duration-150 motion-safe:active:scale-[0.98] cursor-pointer select-none',
        size === 'sm' ? 'h-11 min-w-12 px-2.5 text-xs' : 'h-11 px-4 text-sm',
        liked
          ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          : 'border-border/80 bg-background/80 text-muted-foreground hover:border-rose-400/60 hover:text-rose-700 dark:hover:text-rose-300',
        className
      )}
    >
      <span aria-hidden="true" className={cn(heartStyles.icon, size === 'sm' ? 'size-4' : 'size-5')} data-liked={liked}>
        <Heart className="size-full" strokeWidth={1.9} />
        <span className="text-rose-600 dark:text-rose-400">
          <Heart className={cn('size-full fill-current', heartStyles.fill)} strokeWidth={1.9} />
          <Heart className={cn('size-full fill-current', heartStyles.shard, heartStyles.leftShard)} strokeWidth={1.9} />
          <Heart className={cn('size-full fill-current', heartStyles.shard, heartStyles.rightShard)} strokeWidth={1.9} />
        </span>
      </span>
      <span className="tabular-nums font-bold">{count ?? '—'}</span>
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
