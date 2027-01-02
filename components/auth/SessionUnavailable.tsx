'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';

export function SessionUnavailable() {
  const router = useRouter();
  return (
    <div className="account-shell">
      <section className="account-panel text-center" role="alert">
        <h1 className="text-xl font-semibold">We couldn’t check your sign-in</h1>
        <p className="my-4 text-sm text-muted-foreground">Check your connection and try again.</p>
        <Button type="button" onClick={() => router.refresh()}>Try again</Button>
      </section>
    </div>
  );
}
