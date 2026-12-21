'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Hand, X } from 'lucide-react';
import { UserAvatar } from '@/components/ui/user-avatar';

interface WelcomeBannerProps {
  initialUsername?: string | null;
  initialAvatarUrl?: string | null;
  isWelcomeRedirect?: boolean;
}

export function WelcomeBanner({
  initialUsername,
  initialAvatarUrl,
  isWelcomeRedirect,
}: WelcomeBannerProps) {
  const [username, setUsername] = useState(initialUsername);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl ?? null);
  const [celebrating, setCelebrating] = useState(Boolean(isWelcomeRedirect));

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('welcome') || url.searchParams.has('user')) {
      url.searchParams.delete('welcome');
      url.searchParams.delete('user');
      window.history.replaceState(null, '', url);
    }

    function updateProfile(event: Event) {
      const { avatarUrl, username } = (event as CustomEvent<{ avatarUrl?: string | null; username?: string }>).detail ?? {};
      if (avatarUrl !== undefined) setAvatarUrl(avatarUrl);
      if (username) setUsername(username);
    }

    function updateSession(event: Event) {
      const detail = (event as CustomEvent<{ username?: string }>).detail;
      setUsername(detail?.username ?? null);
      setCelebrating(Boolean(detail?.username));
      updateProfile(event);
    }

    window.addEventListener('hgn:auth-state-changed', updateSession);
    window.addEventListener('hgn:profile-updated', updateProfile);
    return () => {
      window.removeEventListener('hgn:auth-state-changed', updateSession);
      window.removeEventListener('hgn:profile-updated', updateProfile);
    };
  }, []);

  if (!username) return null;

  return (
    <div className="mb-5 flex w-fit max-w-full items-center gap-2.5 rounded-lg border bg-card p-2 text-sm text-card-foreground">
      {avatarUrl ? <UserAvatar src={avatarUrl} className="size-9 shrink-0" /> : (
        <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary-ink">
          <Hand className="size-5" strokeWidth={1.75} />
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate">{celebrating ? 'Welcome to the trail,' : 'Namaste,'} <strong>@{username}</strong></p>
        {celebrating && <p className="text-xs text-muted-foreground">You are signed in.</p>}
      </div>
      <Link href={celebrating ? '/explore' : '/profile'} className="ml-1 inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-medium text-primary-ink">
        {celebrating ? 'Explore' : 'Profile'} <ArrowRight aria-hidden="true" className="motion-arrow size-3.5" />
      </Link>
      {celebrating && (
        <button type="button" onClick={() => setCelebrating(false)} aria-label="Dismiss welcome message" className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-muted">
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  );
}
