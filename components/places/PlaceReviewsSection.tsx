'use client';

import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';

import { useId, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  Star,
  MessageCircle,
  Send,
  Trash2,
  Calendar,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { useActionFeedback } from '@/components/layout/action-feedback';
import { UserAvatar } from '@/components/ui/user-avatar';
import { SocialContactLinks } from '@/components/profile/SocialContactLinks';
import {
  submitPlaceReviewAction,
  deletePlaceCommentAction,
} from '@/app/places/actions';
import { resolveUserAvatar } from '@/lib/constants/avatars';
import type { SocialContact } from '@/lib/profile-social-contact';
import type { Review } from '@/lib/types/places';
import { cn } from '@/lib/utils';

interface PlaceReviewsSectionProps {
  placeId: string;
  placeSlug: string;
  initialReviews: Review[];
  initialAverageRating: number;
  initialReviewCount: number;
  initialUserRating?: number;
  currentUserId: string | null;
  contributorContacts?: Record<string, SocialContact>;
  compact?: boolean;
  onStatsChange?: (averageRating: number, reviewCount: number, commentDelta: number) => void;
}

const STARS = [1, 2, 3, 4, 5];

const RATING_LABELS: Record<number, string> = {
  1: 'Not worth it',
  2: 'Okay',
  3: 'Nice spot',
  4: 'Great place',
  5: 'Must visit',
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Kathmandu',
  });
}

function ratingPreview(average: number, count: number, previous: number, next: number) {
  const reviewCount = Math.max(0, count + Number(next > 0) - Number(previous > 0));
  const sum = average * count - previous + next;
  return { reviewCount, averageRating: reviewCount ? Math.max(1, Math.min(5, sum / reviewCount)) : 0 };
}

export function PlaceReviewsSection({
  placeId,
  placeSlug,
  initialReviews,
  initialAverageRating,
  initialReviewCount,
  initialUserRating,
  currentUserId,
  contributorContacts,
  compact = false,
  onStatsChange,
}: PlaceReviewsSectionProps) {
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [avgRating, setAvgRating] = useState<number>(initialAverageRating);
  const [reviewCount, setReviewCount] = useState<number>(initialReviewCount);

  const ratingName = useId();
  const [ownRating, setOwnRating] = useState(initialUserRating ?? initialReviews.find((review) => review.user_id === currentUserId && review.source !== 'comment')?.rating ?? 0);
  const [selectedRating, setSelectedRating] = useState(ownRating);
  const [hoveredRating, setHoveredRating] = useState<number | null>(null);
  const [commentText, setCommentText] = useState('');
  const [reviewToDelete, setReviewToDelete] = useState<Review | null>(null);
  const report = useActionFeedback();
  const [isPending, startTransition] = useTransition();

  const activeStar = hoveredRating ?? selectedRating;

  const showStats = (average: number, count: number, commentDelta = 0) => {
    setAvgRating(average);
    setReviewCount(count);
    onStatsChange?.(average, count, commentDelta);
  };

  const restore = (commentDelta: number) => {
    setReviews(reviews);
    setOwnRating(ownRating);
    setSelectedRating(selectedRating);
    showStats(avgRating, reviewCount, -commentDelta);
  };

  const handleSubmit = (e: React.FormEvent, type: 'rating' | 'comment') => {
    e.preventDefault();
    if (!currentUserId || isPending || (type === 'rating' ? selectedRating === 0 : !commentText.trim())) return;
    const isRating = type === 'rating';
    const commentDelta = isRating ? 0 : 1;
    const preview = isRating ? ratingPreview(avgRating, reviewCount, ownRating, selectedRating) : { averageRating: avgRating, reviewCount };
    const currentEntry = isRating ? reviews.find((review) => review.user_id === currentUserId && review.source !== 'comment') : undefined;
    const entry: Review = currentEntry ? { ...currentEntry, rating: selectedRating } : {
      id: crypto.randomUUID(),
      place_id: placeId,
      user_id: currentUserId,
      created_at: new Date().toISOString(),
      rating: isRating ? selectedRating : 0,
      comment: isRating ? null : commentText.trim(),
      source: isRating ? 'review' : 'comment',
      profiles: { full_name: 'You', avatar_url: null },
    };
    setReviews(currentEntry ? reviews.map((item) => item === currentEntry ? entry : item) : [entry, ...reviews]);
    if (isRating) setOwnRating(selectedRating);
    showStats(preview.averageRating, preview.reviewCount, commentDelta);

    startTransition(async () => {
      const target = { placeId, slug: placeSlug };
      const res = await submitPlaceReviewAction(type === 'rating'
        ? { ...target, type, rating: selectedRating }
        : { ...target, type, comment: commentText }).catch(() => null);

      if (!res?.success || !res.review) {
        restore(commentDelta);
        report('error', res?.error ?? 'Could not save your feedback. Please try again.');
        return;
      }

      const newEntry = res.review;
      let nextReviews: Review[];
      const existingIdx = reviews.findIndex(
        (r) => r.id === newEntry.id && r.source === newEntry.source
      );
      if (existingIdx >= 0) {
        nextReviews = reviews.map((r, i) => (i === existingIdx ? newEntry : r));
      } else {
        nextReviews = [newEntry, ...reviews];
      }

      setReviews(nextReviews);
      showStats(res.average_rating ?? preview.averageRating, res.review_count ?? preview.reviewCount);
      if (type === 'rating') setOwnRating(newEntry.rating);
      else setCommentText('');
      report('success', isRating ? 'Your rating was saved.' : 'Your comment was posted.');
    });
  };

  const handleDelete = (item: Review) => {
    if (isPending) return;
    setReviewToDelete(null);
    const isRating = item.source !== 'comment';
    const commentDelta = item.comment ? -1 : 0;
    const preview = isRating ? ratingPreview(avgRating, reviewCount, ownRating, 0) : { averageRating: avgRating, reviewCount };
    setReviews(reviews.filter((review) => review.id !== item.id || review.source !== item.source));
    if (isRating) {
      setOwnRating(0);
      setSelectedRating(0);
    }
    showStats(preview.averageRating, preview.reviewCount, commentDelta);
    startTransition(async () => {
      const res = await deletePlaceCommentAction({
        placeId,
        commentId: item.id,
        source: item.source ?? 'review',
        slug: placeSlug,
      }).catch(() => null);

      if (res?.success) {
        showStats(res.average_rating ?? preview.averageRating, res.review_count ?? preview.reviewCount);
        report('success', isRating ? 'Rating removed.' : 'Comment removed.');
      } else {
        restore(commentDelta);
        report('error', res?.error || 'Could not remove your feedback. Please try again.');
      }
    });
  };

  return (
    <section className={cn('space-y-5', compact && 'space-y-3')} aria-label="Ratings and Comments">
      <ConfirmationDialog
        open={Boolean(reviewToDelete)}
        title={reviewToDelete?.source === 'comment' ? 'Remove this comment?' : 'Remove this rating?'}
        description={reviewToDelete?.source === 'comment' ? 'The comment will be permanently removed.' : 'The rating and any comment attached to it will be permanently removed.'}
        confirmLabel={reviewToDelete?.source === 'comment' ? 'Remove comment' : 'Remove rating'}
        onCancel={() => setReviewToDelete(null)}
        onConfirm={() => { if (reviewToDelete) handleDelete(reviewToDelete) }}
      />
      {!compact && (
        <div className="space-y-3">
          <h2 className="text-xl font-bold">Ratings &amp; Comments</h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border bg-card px-4 py-3">
            <span aria-hidden="true" className="flex gap-1">
              {STARS.map((star) => (
                <span key={star} className="relative inline-flex text-muted-foreground/55">
                  <Star className="size-5" />
                  {avgRating > star - 1 && (
                    <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${Math.min(1, avgRating - star + 1) * 100}%` }}>
                      <Star className="size-5 fill-amber-400 text-amber-700 dark:text-amber-300" />
                    </span>
                  )}
                </span>
              ))}
            </span>
            {reviewCount > 0 ? (
              <>
                <strong className="tabular-nums">{avgRating.toFixed(1)} <span className="text-sm font-normal text-muted-foreground">out of 5</span></strong>
                <span className="text-sm text-muted-foreground">({reviewCount} {reviewCount === 1 ? 'rating' : 'ratings'})</span>
              </>
            ) : <span className="text-sm text-muted-foreground">No ratings yet</span>}
          </div>
        </div>
      )}

      {currentUserId ? (
        <div className={cn('space-y-4 rounded-2xl border bg-card', compact ? 'p-3' : 'p-5')}>
          <form onSubmit={(event) => handleSubmit(event, 'rating')} className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
            <fieldset disabled={isPending}>
              <legend className="text-sm font-semibold">{ownRating ? 'Your rating' : 'Rate this place'}</legend>
              <div className="flex" onMouseLeave={() => setHoveredRating(null)}>
                {STARS.map((star) => (
                  <label key={star} onMouseEnter={() => setHoveredRating(star)} className="relative grid size-11 cursor-pointer place-items-center rounded-lg has-focus-visible:outline-2 has-focus-visible:outline-primary-ink hover:bg-primary/10">
                    <input type="radio" className="absolute inset-0 size-full cursor-pointer opacity-0" name={ratingName} value={star} checked={selectedRating === star} onChange={() => setSelectedRating(star)} aria-label={`${star} out of 5 stars`} />
                    <Star aria-hidden="true" className={cn('pointer-events-none size-5 transition-colors', star <= activeStar ? 'fill-amber-400 text-amber-700 dark:text-amber-300' : 'text-muted-foreground/70')} />
                  </label>
                ))}
              </div>
              <p className="min-h-4 text-xs text-muted-foreground">{activeStar ? RATING_LABELS[activeStar] : 'Choose 1 to 5 stars.'}</p>
            </fieldset>
            <Button type="submit" disabled={isPending || !selectedRating || ownRating === selectedRating} className="min-h-11">
              {ownRating ? 'Update rating' : 'Save rating'}
            </Button>
          </form>

          <form onSubmit={(event) => handleSubmit(event, 'comment')} className="space-y-2 border-t pt-4">
            <label className="block text-sm font-semibold">
              Share a comment
              <textarea
                value={commentText}
                disabled={isPending}
                onChange={(event) => setCommentText(event.target.value)}
                rows={compact ? 2 : 3}
                maxLength={4000}
                placeholder="What should other travelers know?"
                className="mt-2 block w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm font-normal placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
              />
            </label>
            <div className="flex justify-end">
              <Button type="submit" variant="outline" className="min-h-11" disabled={isPending || !commentText.trim()}>
                <Send aria-hidden="true" /> Post comment
              </Button>
            </div>
          </form>
        </div>
      ) : (
        <div
          className={cn(
            'rounded-2xl border border-dashed border-border bg-muted/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3',
            compact ? 'p-3' : 'p-5'
          )}
        >
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-foreground">
              Visited this spot?
            </p>
            <p className="text-xs text-muted-foreground">
              Sign in to leave a star rating or share a comment.
            </p>
          </div>
          <Link
            href={`/login?redirectedFrom=${encodeURIComponent(`/places/${placeSlug}`)}`}
            className={buttonVariants({ className: 'min-h-11 self-start rounded-xl font-semibold gap-1.5' })}
          >
            <MessageCircle aria-hidden="true" className="size-3.5" />
            <span>Sign in to rate or comment</span>
          </Link>
        </div>
      )}

      {isPending && <p role="status" className="text-sm text-muted-foreground">Saving your feedback…</p>}

      {/* Comments Feed */}
      {!compact && (
        <>
          {reviews.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center border rounded-2xl bg-muted/30">
              <Star className="h-10 w-10 mb-3 text-muted-foreground/30" aria-hidden="true" />
              <p className="font-semibold mb-1">No ratings or comments yet</p>
              <p className="text-sm text-muted-foreground">
                Be the first traveler to rate this place or share a note.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {reviews.map((review) => {
                const { avatarUrl } = resolveUserAvatar(review.profiles?.avatar_url, null);
                const displayName = review.profiles?.username
                  ? `@${review.profiles.username}`
                  : review.profiles?.full_name || 'Traveler';
                const canDelete = Boolean(
                  currentUserId && review.user_id === currentUserId
                );

                return (
                  <article
                    key={`${review.source ?? 'review'}-${review.id}`}
                    className="p-4 sm:p-5 rounded-2xl border border-border bg-card space-y-2.5 animate-in fade-in-0 duration-200"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar src={avatarUrl} className="size-9" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-sm text-foreground truncate">
                              {displayName}
                            </p>
                            {review.rating > 0 && (
                              <div className="flex items-center gap-0.5" aria-label={`${review.rating} stars`}>
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <Star
                                    key={star}
                                    className={cn(
                                      'h-3.5 w-3.5',
                                      star <= review.rating
                                        ? 'fill-amber-500 text-amber-500'
                                        : 'text-muted-foreground/25'
                                    )}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5">
                            <Calendar className="h-3 w-3" aria-hidden="true" />
                            <time dateTime={review.created_at}>{formatDate(review.created_at)}</time>
                          </div>
                          <SocialContactLinks contact={contributorContacts?.[review.user_id]} name={displayName} />
                        </div>
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setReviewToDelete(review)}
                          disabled={isPending}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                          title={review.source === 'comment' ? 'Delete comment' : 'Delete rating'}
                          aria-label={review.source === 'comment' ? 'Delete comment' : 'Delete rating'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {review.comment && (
                      <p className="text-sm text-muted-foreground leading-relaxed sm:pl-12 whitespace-pre-wrap wrap-anywhere">
                        {review.comment}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
