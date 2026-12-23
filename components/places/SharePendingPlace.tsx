'use client';

import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { useActionFeedback } from '@/components/layout/action-feedback';
import { sharePendingPlaceAction } from '@/app/places/actions';

export function SharePendingPlace({ id, slug }: { id: string; slug: string }) {
  const [busy, startTransition] = useTransition();
  const report = useActionFeedback();

  function share() {
    if (busy) return;
    startTransition(async () => {
      const result = await sharePendingPlaceAction(id, slug).catch(() => null);
      if (!result || 'error' in result) {
        report('error', result?.error ?? 'Could not share your place. Please try again.');
        return;
      }
      report('success', 'Your photos and directions are now public and marked pending verification.');
    });
  }

  return (
    <div className="space-y-2 pt-1">
      <p className="text-muted-foreground">You can share the photos and directions publicly during review.</p>
      <Button type="button" variant="outline" className="h-11" onClick={share} disabled={busy}>
        {busy ? 'Sharing…' : 'Make pending place public'}
      </Button>
    </div>
  );
}
