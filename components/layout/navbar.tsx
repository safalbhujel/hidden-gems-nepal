'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Popover } from '@base-ui/react/popover';
import {
  ArrowUpRight, ChevronDown, Compass, Gem, House, Landmark, Layers, ListFilter,
  CircleHelp, LogOut, Map as MapIcon, MapPin, Menu, Mountain, Plus, Star, Trees, UserRound,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { getGoogleAvatar, resolveUserAvatar } from '@/lib/constants/avatars';
import { UserAvatar } from '@/components/ui/user-avatar';
import { Logo } from '@/components/layout/logo';
import { logout } from '@/app/(auth)/actions';
import { SiteSearch, ThemeControl } from './navigation-controls';
import { ScrollProgress } from './site-utilities';

const MAP_HREF = '/explore?view=map#explore-results';
const DISTRICTS_HREF = '/#home-districts';
const destinations = {
  explore: [
    { href: '/explore', label: 'All places', icon: Compass },
    { href: '/explore?sort=highest_rated', label: 'Top rated', icon: Star },
    { href: '/explore?sort=most_hidden', label: 'Most hidden', icon: Gem },
    { href: '/explore#explore-filters', label: 'Categories', icon: ListFilter },
  ],
  districts: [
    { href: '/explore?district=kathmandu', label: 'Kathmandu Valley', icon: Landmark },
    { href: '/explore?district=kaski', label: 'Pokhara & Kaski', icon: MapPin },
    { href: '/explore?district=chitwan', label: 'Chitwan', icon: Trees },
    { href: '/explore?district=mustang', label: 'Mustang', icon: Mountain },
    { href: DISTRICTS_HREF, label: 'All 77 districts', icon: Layers },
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
  district?: string | null;
};

function NavbarWithSearch(props: NavbarFrameProps) {
  const params = useSearchParams();
  return <NavbarFrame {...props} view={params.get('view')} sort={params.get('sort')} district={params.get('district')} />;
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

function NavbarFrame({ pathname, userProfile, onLogout, view, sort, district }: NavbarFrameProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<NavigationMenu | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const onExplore = pathname === '/explore';
  const onMap = onExplore && view === 'map';
  const section = onMap ? 'map'
    : onExplore && district ? 'districts'
    : onExplore || pathname.startsWith('/places/') ? 'explore'
    : undefined;
  const exploreHref = onExplore && !onMap && !district
    ? sort === 'highest_rated' || sort === 'most_hidden' ? '/explore?sort=' + sort : '/explore'
    : undefined;
  const districtHref = onExplore && !onMap && district ? '/explore?district=' + district : undefined;
  const primaryLinks = [
    { href: '/', label: 'Home', icon: House },
    { href: MAP_HREF, label: 'Interactive map', icon: MapIcon },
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
    <header className="site-header sticky top-0 z-50">
      <div className="site-shell site-navbar">
        <Logo height={60} priority className="site-navbar-brand shrink-0" />

        <nav className="site-nav-rail hidden lg:flex" data-section={section} aria-label="Main navigation">
          {renderMenu('explore', 'Explore', exploreHref)}
          <Link href={MAP_HREF} prefetch={false} aria-current={onMap ? 'page' : undefined} className="site-nav-segment" data-link="map">
            Interactive Map
          </Link>
          {renderMenu('districts', 'Districts', districtHref)}
          <Link href="/faq" aria-current={pathname === '/faq' ? 'page' : undefined} className="site-nav-segment">FAQ</Link>
        </nav>

        <div className="site-navbar-actions flex items-center gap-1.5">
          <SiteSearch />
          <div className="hidden lg:contents">
            <ThemeControl />
            <Popover.Root open={accountOpen} onOpenChange={setAccountOpen}>
              <Popover.Trigger className="nav-tool" aria-label="Account" title="Account">
                {userProfile ? <UserAvatar src={userProfile.avatarUrl} className="size-7 rounded-lg" /> : <UserRound aria-hidden="true" className="size-4" />}
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner align="end" sideOffset={10} className="z-60 hidden lg:block">
                  <Popover.Popup aria-label="Account" className="nav-surface min-w-38 p-1.5">
                    {userProfile ? (
                      <>
                        <Link href="/profile" onNavigate={closeAccount} className="nav-menu-item">Your profile</Link>
                        <button type="button" onClick={() => { closeAccount(); void onLogout() }} className="nav-menu-item w-full"><LogOut aria-hidden="true" className="size-4" /> Log out</button>
                      </>
                    ) : (
                      <>
                        <Link href="/login" onNavigate={closeAccount} className="nav-menu-item">Log in</Link>
                        <Link href="/signup" onNavigate={closeAccount} className="nav-menu-item">Sign up</Link>
                      </>
                    )}
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            <Link href="/submit" className="nav-share" aria-current={pathname === '/submit' ? 'page' : undefined}>
              <Plus aria-hidden="true" className="size-4" /> Share a Place
            </Link>
          </div>
          <Link href={MAP_HREF} prefetch={false} aria-label="Interactive map" aria-current={onMap ? 'page' : undefined} className="nav-tool lg:hidden">
            <MapIcon aria-hidden="true" className="size-4" />
          </Link>
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger className="nav-tool nav-mobile-trigger lg:hidden">
              <Menu aria-hidden="true" className="size-4" /> Menu
            </SheetTrigger>
            <SheetContent side="right" className="site-navigation-drawer gap-0 data-[side=right]:w-[min(24rem,calc(100%_-_1rem))]">
              <div className="flex min-h-19 items-center gap-2 border-b px-4 pr-15">
                <Logo height={52} className="shrink-0" onNavigate={closeMobileMenu} />
                <SheetTitle className="text-lg font-semibold">Menu</SheetTitle>
              </div>
              <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4" aria-label="Mobile navigation">
                <div className="grid gap-0.5">
                  <h2 className="site-nav-group-label">Discover</h2>
                  <DestinationLinks items={primaryLinks} current={onMap ? MAP_HREF : pathname === '/' ? '/' : undefined} onNavigate={closeMobileMenu} />
                  <DestinationLinks items={destinations.explore} current={exploreHref} onNavigate={closeMobileMenu} />
                </div>
                <div className="grid gap-0.5 border-t pt-4">
                  <h2 className="site-nav-group-label">Districts</h2>
                  <DestinationLinks items={destinations.districts} current={districtHref} onNavigate={closeMobileMenu} />
                </div>
              </nav>
              <div className="site-nav-drawer-actions grid grid-cols-2 gap-2 border-t p-4">
                <div className="col-span-2"><ThemeControl showLabel /></div>
                <Link href="/submit" onNavigate={closeMobileMenu} aria-current={pathname === '/submit' ? 'page' : undefined} className={buttonVariants({ className: 'col-span-2 h-11' })}>
                  <Plus aria-hidden="true" /> Share a Place
                </Link>
                {userProfile ? (
                  <>
                    <Link href="/profile" onNavigate={closeMobileMenu} aria-current={pathname === '/profile' ? 'page' : undefined} className={buttonVariants({ variant: 'outline', className: 'h-11 min-w-0 gap-2' })}>
                      <UserAvatar src={userProfile.avatarUrl} className="size-6.5" />
                      <span className="truncate">@{userProfile.username}</span>
                    </Link>
                    <SheetClose render={<Button variant="ghost" onClick={onLogout} className="h-11" />}>
                      <LogOut aria-hidden="true" /> Log Out
                    </SheetClose>
                  </>
                ) : (
                  <>
                    <Link href="/login" onNavigate={closeMobileMenu} className={buttonVariants({ variant: 'ghost', className: 'h-11' })}>Log In</Link>
                    <Link href="/signup" onNavigate={closeMobileMenu} className={buttonVariants({ variant: 'outline', className: 'h-11' })}>Sign Up</Link>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
      <ScrollProgress />
    </header>
  );
}
