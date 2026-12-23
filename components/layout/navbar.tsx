'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Popover } from '@base-ui/react/popover';
import {
  ArrowUpRight, BadgeCheck, Bookmark, ChevronDown, Clock3, Compass, Gem, House, ListFilter,
  CircleHelp, LogOut, Map as MapIcon, Menu, Mountain, Plus, Settings, Star, UserRound, X,
} from 'lucide-react';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { getGoogleAvatar, resolveUserAvatar } from '@/lib/constants/avatars';
import { UserAvatar } from '@/components/ui/user-avatar';
import { Logo } from '@/components/layout/logo';
import { logout } from '@/app/(auth)/actions';
import { SiteSearch } from './navigation-controls';
import { ScrollProgress } from './site-utilities';

const MAP_HREF = '/explore?view=map#explore-results';
const SAVED_HREF = '/profile?tab=saved';
const savedDestination = { href: SAVED_HREF, label: 'Saved places', icon: Bookmark };
const destinations = {
  explore: [
    { href: '/explore', label: 'All places', icon: Compass },
    { href: '/explore#explore-filters', label: 'Categories', icon: ListFilter },
    { href: '/explore?sort=highest_rated&status=verified', label: 'Top rated', icon: Star },
    { href: '/explore?sort=most_hidden&status=verified', label: 'Most hidden', icon: Gem },
    { href: '/explore?status=verified', label: 'Verified places', icon: BadgeCheck },
    { href: '/explore?status=pending', label: 'Awaiting verification', icon: Clock3 },
  ],
  trips: [
    { href: '/#trip-ideas', label: 'Trip ideas', icon: Mountain },
    { href: '/#plan-a-visit', label: 'Plan a visit', icon: MapIcon },
    savedDestination,
  ],
};

type NavigationMenu = keyof typeof destinations;
type Destination = (typeof destinations)[NavigationMenu][number];

export interface NavbarUserProfile {
  username: string;
  avatarUrl: string | null;
}

interface NavbarProps {
  initialUserProfile?: NavbarUserProfile | null;
}

export function Navbar({ initialUserProfile = null }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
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
          const { avatarUrl } = resolveUserAvatar(profile?.avatar_url, getGoogleAvatar(user));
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
          avatarUrl: avatarUrl === undefined ? previous?.avatarUrl ?? null : avatarUrl,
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

  if (pathname.startsWith('/admin')) {
    return null;
  }

  const frameProps = { pathname, userProfile, onLogout: handleLogout };
  return (
    <Suspense fallback={<NavbarFrame {...frameProps} />}>
      <NavbarWithSearch {...frameProps} />
    </Suspense>
  );
}

type NavbarFrameProps = {
  pathname: string;
  userProfile: NavbarUserProfile | null;
  onLogout: () => Promise<void>;
  view?: string | null;
  sort?: string | null;
  status?: string | null;
  tab?: string | null;
};

function NavbarWithSearch(props: NavbarFrameProps) {
  const params = useSearchParams();
  return <NavbarFrame {...props} view={params.get('view')} sort={params.get('sort')} status={params.get('status')} tab={params.get('tab')} />;
}

function DestinationLinks({ items, current, onNavigate }: {
  items: Destination[];
  current?: string;
  onNavigate: () => void;
}) {
  return items.map(({ href, label, icon: Icon }) => (
    <Link key={href} href={href} prefetch={false} onNavigate={onNavigate} aria-current={current === href ? 'page' : undefined} className="site-nav-destination">
      <span className="site-nav-destination-icon"><Icon aria-hidden="true" className="size-4" /></span>
      <span>{label}</span>
      <ArrowUpRight aria-hidden="true" className="site-nav-destination-arrow size-3.5" />
    </Link>
  ));
}

function NavbarFrame({ pathname, userProfile, onLogout, view, sort, status, tab }: NavbarFrameProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<NavigationMenu | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const onExplore = pathname === '/explore';
  const onMap = onExplore && view === 'map';
  const tripsHref = pathname === '/profile' && tab === 'saved' ? SAVED_HREF : undefined;
  const section = onMap ? 'map'
    : tripsHref ? 'trips'
    : onExplore || pathname.startsWith('/places/') ? 'explore'
    : undefined;
  const exploreHref = onExplore && !onMap
    ? status === 'pending' ? '/explore?status=pending'
      : sort === 'highest_rated' || sort === 'most_hidden' ? `/explore?sort=${sort}&status=verified`
        : status === 'verified' ? '/explore?status=verified' : '/explore'
    : undefined;
  const accountLinks = userProfile
    ? [{ href: '/profile', label: 'Your profile', icon: UserRound }]
    : [
      { href: '/login', label: 'Log in', icon: UserRound },
      { href: '/signup', label: 'Sign up', icon: Plus },
    ];
  const helpLinks = [
    { href: '/settings', label: 'Settings', icon: Settings },
    { href: '/faq', label: 'FAQ', icon: CircleHelp },
  ];

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    function closeHiddenMenu() {
      if (desktop.matches) setMobileMenuOpen(false);
      else {
        setOpenMenu(null);
        setAccountOpen(false);
      }
    }
    desktop.addEventListener('change', closeHiddenMenu);
    return () => desktop.removeEventListener('change', closeHiddenMenu);
  }, []);

  const closeMobileMenu = () => setMobileMenuOpen(false);
  const closeDesktopMenu = () => setOpenMenu(null);
  const closeAccount = () => setAccountOpen(false);

  function renderMenu(name: NavigationMenu, label: string, current?: string) {
    return (
      <Popover.Root
        open={openMenu === name}
        onOpenChange={(open) => setOpenMenu((previous) => open ? name : previous === name ? null : previous)}
      >
        <Popover.Trigger className="site-nav-segment" data-link={name}>
          {label}
          <ChevronDown aria-hidden="true" className="site-nav-chevron size-3.5" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Backdrop className="site-nav-backdrop" />
          <Popover.Positioner sideOffset={12} collisionPadding={16} className="z-60 hidden lg:block">
            <Popover.Popup className="site-nav-popup nav-surface" aria-label={label}>
              <DestinationLinks items={destinations[name]} current={current} onNavigate={closeDesktopMenu} />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    );
  }

  return (
    <>
      <header className="site-header sticky top-0 z-50">
        <div className="site-shell site-navbar">
          <div className="site-navbar-leading flex shrink-0 items-center gap-1 lg:gap-4">
            <Logo height={60} priority className="site-navbar-brand shrink-0" />
            <SiteSearch />
          </div>

          <nav className="site-nav-rail hidden lg:flex" data-section={section} aria-label="Main navigation">
            {renderMenu('explore', 'Explore', exploreHref)}
            <Link href={MAP_HREF} prefetch={false} aria-current={onMap ? 'page' : undefined} className="site-nav-segment" data-link="map">
              Interactive Map
            </Link>
            {renderMenu('trips', 'Plan a Trip', tripsHref)}
            <Link href="/submit" className="nav-share self-center" aria-current={pathname === '/submit' ? 'page' : undefined}>
              <Plus aria-hidden="true" className="size-4 shrink-0" /> Submit a Gem
            </Link>
          </nav>

          <div className="site-navbar-actions hidden shrink-0 items-center lg:flex">
            <Popover.Root open={accountOpen} onOpenChange={setAccountOpen}>
              <Popover.Trigger className="nav-tool" aria-label="Profile" title="Profile" aria-current={pathname === '/profile' ? 'page' : undefined}>
                {userProfile?.avatarUrl ? <UserAvatar src={userProfile.avatarUrl} className="size-7 rounded-lg" /> : <UserRound aria-hidden="true" className="size-5" />}
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Backdrop className="site-nav-backdrop" />
                <Popover.Positioner align="end" sideOffset={10} className="z-60">
                  <Popover.Popup aria-label="Profile menu" className="nav-surface min-w-46 p-1.5">
                    <DestinationLinks items={accountLinks} current={pathname} onNavigate={closeAccount} />
                    {userProfile && <DestinationLinks items={[savedDestination]} current={tripsHref} onNavigate={closeAccount} />}
                    <DestinationLinks items={helpLinks} current={pathname} onNavigate={closeAccount} />
                    {userProfile && (
                      <button type="button" onClick={() => { closeAccount(); void onLogout() }} className="nav-menu-item w-full"><LogOut aria-hidden="true" className="size-4" /> Log out</button>
                    )}
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
          </div>
        </div>
        <ScrollProgress />
      </header>

      <nav className="site-mobile-dock lg:hidden" aria-label="Main navigation" data-print-hide>
        <Link href="/explore" className="site-dock-item" aria-current={section === 'explore' ? 'page' : undefined}>
          <Compass aria-hidden="true" className="size-5" /><span>Explore</span>
        </Link>
        <Link href={MAP_HREF} className="site-dock-item" aria-current={onMap ? 'page' : undefined}>
          <MapIcon aria-hidden="true" className="size-5" /><span>Map</span>
        </Link>
        <Link href="/submit" className="site-dock-item site-dock-submit" aria-current={pathname === '/submit' ? 'page' : undefined}>
          <Plus aria-hidden="true" className="size-5" /><span>Submit</span>
        </Link>
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetTrigger className="site-dock-item" aria-label="More navigation">
            <span className="site-icon-switch" data-switched={mobileMenuOpen} aria-hidden="true">
              <Menu className="size-5" /><X className="size-5" />
            </span>
            <span>More</span>
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[min(42rem,88dvh)] gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)] lg:hidden">
            <div className="flex min-h-17 items-center border-b px-5 pr-16">
              <SheetTitle className="text-lg font-semibold">More</SheetTitle>
            </div>
            <nav className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-4" aria-label="More destinations">
              <div className="grid gap-0.5">
                <DestinationLinks items={[{ href: '/', label: 'Home', icon: House }, ...accountLinks]} current={pathname} onNavigate={closeMobileMenu} />
                <DestinationLinks items={destinations.trips} current={tripsHref} onNavigate={closeMobileMenu} />
              </div>
              <details className="rounded-xl border px-2">
                <summary className="site-nav-disclosure flex min-h-11 cursor-pointer items-center justify-between gap-2 px-2 text-sm font-semibold">
                  Browse by category or ranking <ChevronDown aria-hidden="true" className="site-nav-chevron size-4" />
                </summary>
                <div className="grid gap-0.5 pb-2">
                  <DestinationLinks items={destinations.explore.slice(1)} current={exploreHref} onNavigate={closeMobileMenu} />
                </div>
              </details>
              <div className="grid gap-0.5 border-t pt-3">
                <DestinationLinks items={helpLinks} current={pathname} onNavigate={closeMobileMenu} />
                {userProfile && <button type="button" onClick={() => { closeMobileMenu(); void onLogout() }} className="nav-menu-item w-full"><LogOut aria-hidden="true" className="size-4" /> Log out</button>}
              </div>
            </nav>
          </SheetContent>
        </Sheet>
      </nav>
    </>
  );
}
