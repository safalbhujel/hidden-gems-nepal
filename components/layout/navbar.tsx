'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, Mountain, Compass, Gem, LogOut } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { resolveUserAvatar } from '@/lib/constants/avatars';
import { Logo } from '@/components/layout/logo';
import { logout } from '@/app/(auth)/actions';

const navLinks = [
  { href: '/', label: 'Home', icon: Mountain },
  { href: '/explore', label: 'Explore', icon: Compass },
  { href: '/submit', label: 'Share a Place', icon: Gem },
];

export interface NavbarUserProfile {
  username: string;
  avatarUrl: string;
}

interface NavbarProps {
  initialUserProfile?: NavbarUserProfile | null;
}

export function Navbar({ initialUserProfile = null }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userProfile, setUserProfile] = useState<NavbarUserProfile | null>(
    initialUserProfile
  );

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    let revision = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
      clearTimeout(timer);
      const currentRevision = ++revision;
      const user = session?.user;

      if (!user) {
        setUserProfile(null);
        return;
      }

      // Supabase calls must run after its auth callback releases the session lock.
      timer = setTimeout(async () => {
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('username, avatar_url')
            .eq('id', user.id)
            .maybeSingle();
          if (currentRevision !== revision) return;

          const metadataName = user.user_metadata?.username;
          const username = profile?.username
            || (typeof metadataName === 'string' ? metadataName : null)
            || user.email?.split('@')[0];
          const { avatarUrl } = resolveUserAvatar(profile?.avatar_url, user.user_metadata);
          setUserProfile(username ? { username, avatarUrl } : null);
        } catch (error) {
          console.warn('[Navbar] Could not refresh the profile:', error);
        }
      }, 0);
    });

    function handleProfileUpdate(event: Event) {
      const { avatarUrl, username } =
        (event as CustomEvent<Partial<NavbarUserProfile>>).detail ?? {};
      clearTimeout(timer);
      revision++;
      setUserProfile((previous) => {
        const handle = username || previous?.username;
        return handle ? {
          username: handle,
          avatarUrl: avatarUrl || previous?.avatarUrl || '/avatars/snow-leopard.svg',
        } : null;
      });
    }

    function handleAuthStateChanged(event: Event) {
      const { username } =
        (event as CustomEvent<Partial<NavbarUserProfile>>).detail ?? {};
      if (username) {
        handleProfileUpdate(event);
      } else {
        clearTimeout(timer);
        revision++;
        setUserProfile(null);
      }
    }

    window.addEventListener('hgn:profile-updated', handleProfileUpdate);
    window.addEventListener('hgn:auth-state-changed', handleAuthStateChanged);

    return () => {
      revision++;
      clearTimeout(timer);
      subscription.unsubscribe();
      window.removeEventListener('hgn:profile-updated', handleProfileUpdate);
      window.removeEventListener('hgn:auth-state-changed', handleAuthStateChanged);
    };
  }, []);


  async function handleLogout() {
    setUserProfile(null);
    try {
      localStorage.removeItem('hgn_cached_user');
      sessionStorage.removeItem('hgn_cached_user');
      window.dispatchEvent(new CustomEvent('hgn:auth-state-changed', { detail: {} }));
    } catch {}

    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch (err) {
      console.warn('[Navbar] browser signOut notice:', err);
    }
    try {
      await logout();
    } catch {
      router.push('/');
      router.refresh();
    }
  }

  // Hide public navbar inside the isolated admin console
  if (pathname.startsWith('/admin')) {
    return null;
  }

  return (
    <header className="sticky top-0 z-50 border-b bg-background">
      <div className="site-shell flex min-h-17 items-center justify-between gap-4">
        <Logo height={60} priority className="shrink-0" />

        <nav className="hidden items-center gap-7 md:flex" aria-label="Main navigation">
          {navLinks.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} className="site-nav-link">
              {label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {userProfile ? (
            <>
              <Link href="/profile" className="flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium transition-colors hover:bg-muted">
                <Image src={userProfile.avatarUrl} alt="" width={26} height={26} unoptimized className="size-6.5 rounded-full object-cover" />
                <span className="max-w-36 truncate">@{userProfile.username}</span>
              </Link>
              <Button variant="ghost" onClick={handleLogout} className="h-10 px-3">
                <LogOut aria-hidden="true" /> Log Out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login" className={buttonVariants({ variant: 'ghost', className: 'h-10 px-3' })}>Log In</Link>
              <Link href="/signup" className={buttonVariants({ className: 'h-10 px-4' })}>Sign Up</Link>
            </>
          )}
        </div>

        <div className="md:hidden">
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger render={<Button variant="ghost" size="icon" className="size-11" />}>
              <Menu aria-hidden="true" className="size-5" />
              <span className="sr-only">Toggle menu</span>
            </SheetTrigger>
            <SheetContent side="right" className="max-w-[min(22rem,100%)] overflow-y-auto overscroll-contain px-5 pt-5 pb-6">
              <SheetTitle className="pr-10 text-lg font-semibold">Menu</SheetTitle>
              <nav className="grid border-y py-2" aria-label="Mobile navigation">
                {navLinks.map(({ href, label, icon: Icon }) => (
                  <Link key={href} href={href} onNavigate={() => setMobileMenuOpen(false)} aria-current={pathname === href ? 'page' : undefined} className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-base font-medium hover:bg-muted aria-[current=page]:text-primary-ink">
                    <Icon aria-hidden="true" className="size-5" /> {label}
                  </Link>
                ))}
              </nav>
              <div className="grid gap-2">
                {userProfile ? (
                  <>
                    <Link href="/profile" onNavigate={() => setMobileMenuOpen(false)} className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-sm font-medium hover:bg-muted">
                      <Image src={userProfile.avatarUrl} alt="" width={32} height={32} unoptimized className="size-8 rounded-full object-cover" />
                      <span className="truncate">@{userProfile.username}</span>
                    </Link>
                    <SheetClose render={<Button variant="outline" onClick={handleLogout} className="h-11" />}>
                      <LogOut aria-hidden="true" /> Log Out
                    </SheetClose>
                  </>
                ) : (
                  <>
                    <Link href="/login" onNavigate={() => setMobileMenuOpen(false)} className={buttonVariants({ variant: 'outline', className: 'h-11' })}>Log In</Link>
                    <Link href="/signup" onNavigate={() => setMobileMenuOpen(false)} className={buttonVariants({ className: 'h-11' })}>Sign Up</Link>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
