'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, X } from 'lucide-react';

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
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl || '/avatars/snow-leopard.svg');
  const [celebrating, setCelebrating] = useState(Boolean(isWelcomeRedirect));

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('welcome') || url.searchParams.has('user')) {
      url.searchParams.delete('welcome');
      url.searchParams.delete('user');
      window.history.replaceState(null, '', url);
    }

    function updateProfile(event: Event) {
      const { avatarUrl, username } = (event as CustomEvent<{ avatarUrl?: string; username?: string }>).detail ?? {};
      if (avatarUrl) setAvatarUrl(avatarUrl);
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
    <div className="mb-5 flex w-fit max-w-full items-center gap-2.5 rounded-lg border border-[#fffaf5]/35 bg-[#241c15] p-2 text-sm text-[#fffaf5]">
      <Image src={avatarUrl} alt="" width={28} height={28} unoptimized className="size-7 shrink-0 rounded-full object-cover" />
      <div className="min-w-0">
        <p className="truncate">{celebrating ? 'Welcome to the trail,' : 'Namaste,'} <strong>@{username}</strong></p>
        {celebrating && <p className="text-xs text-[#f4eadb]">You are signed in.</p>}
      </div>
      <Link href={celebrating ? '/explore' : '/profile'} className="ml-1 inline-flex min-h-8 shrink-0 items-center gap-1 text-xs font-medium text-primary">
        {celebrating ? 'Explore' : 'Profile'} <ArrowRight aria-hidden="true" className="motion-arrow size-3.5" />
      </Link>
      {celebrating && (
        <button type="button" onClick={() => setCelebrating(false)} aria-label="Dismiss welcome message" className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-white/10">
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  );
}
