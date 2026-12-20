'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Popover } from '@base-ui/react/popover';
import {
  ArrowUpRight, ChevronDown, Compass, Gem, House, Landmark, Layers, ListFilter,
  LogOut, Map as MapIcon, MapPin, Menu, Mountain, Plus, Star, Trees,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { resolveUserAvatar } from '@/lib/constants/avatars';
import { Logo } from '@/components/layout/logo';
import { logout } from '@/app/(auth)/actions';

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
  avatarUrl: string;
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
  const onExplore = pathname === '/explore';
  const onMap = onExplore && view === 'map';
  const section = pathname === '/' ? 'home'
    : onMap ? 'map'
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
  ];

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    function closeHiddenMenu() {
      if (desktop.matches) setMobileMenuOpen(false);
      else setOpenMenu(null);
    }
    desktop.addEventListener('change', closeHiddenMenu);
    return () => desktop.removeEventListener('change', closeHiddenMenu);
  }, []);

  const closeMobileMenu = () => setMobileMenuOpen(false);
  const closeDesktopMenu = () => setOpenMenu(null);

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
          <Popover.Positioner sideOffset={14} collisionPadding={16} className="z-60 hidden lg:block">
            <Popover.Popup className="site-nav-popup" aria-label={label}>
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
        <Logo height={56} priority className="site-navbar-brand shrink-0" />

        <nav className="site-nav-rail hidden lg:grid" data-section={section} aria-label="Main navigation">
          <Link href="/" aria-current={pathname === '/' ? 'page' : undefined} className="site-nav-segment" data-link="home">Home</Link>
          {renderMenu('explore', 'Explore', exploreHref)}
          <Link href={MAP_HREF} prefetch={false} aria-current={onMap ? 'page' : undefined} className="site-nav-segment" data-link="map">
            <MapIcon aria-hidden="true" className="size-4" /> Map
          </Link>
          {renderMenu('districts', 'Districts', districtHref)}
        </nav>

        <div className="site-navbar-actions hidden items-center gap-1.5 lg:flex">
          <Link href="/submit" aria-current={pathname === '/submit' ? 'page' : undefined} className={buttonVariants({ className: 'h-11 gap-1.5 px-3' })}>
            <Plus aria-hidden="true" /> Share a Place
          </Link>
          <span aria-hidden="true" className="mx-1 h-6 border-l" />
          {userProfile ? (
            <>
              <Link href="/profile" aria-current={pathname === '/profile' ? 'page' : undefined} aria-label={`Profile for @${userProfile.username}`} className={buttonVariants({ variant: 'ghost', className: 'h-11 px-2' })}>
                <Image src={userProfile.avatarUrl} alt="" width={28} height={28} unoptimized className="size-7 rounded-full object-cover" />
                <span className="hidden max-w-24 truncate xl:inline">@{userProfile.username}</span>
              </Link>
              <Button type="button" variant="ghost" size="icon" onClick={onLogout} className="size-11" aria-label="Log out" title="Log out">
                <LogOut aria-hidden="true" />
              </Button>
            </>
          ) : (
            <>
              <Link href="/login" className={buttonVariants({ variant: 'ghost', className: 'h-11 px-2.5' })}>Log In</Link>
              <Link href="/signup" className={buttonVariants({ variant: 'outline', className: 'h-11 px-3' })}>Sign Up</Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <Link href={MAP_HREF} prefetch={false} aria-current={onMap ? 'page' : undefined} className={buttonVariants({ variant: 'ghost', className: 'site-navbar-map h-11 px-2.5' })}>
            <MapIcon aria-hidden="true" /> Map
          </Link>
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger render={<Button variant="outline" className="h-11 px-2.5" />}>
              <Menu aria-hidden="true" className="size-4" /> Menu
            </SheetTrigger>
            <SheetContent side="right" className="gap-0 data-[side=right]:w-[min(24rem,calc(100%_-_1rem))]">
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
                <Link href="/submit" onNavigate={closeMobileMenu} aria-current={pathname === '/submit' ? 'page' : undefined} className={buttonVariants({ className: 'col-span-2 h-11' })}>
                  <Plus aria-hidden="true" /> Share a Place
                </Link>
                {userProfile ? (
                  <>
                    <Link href="/profile" onNavigate={closeMobileMenu} aria-current={pathname === '/profile' ? 'page' : undefined} className={buttonVariants({ variant: 'outline', className: 'h-11 min-w-0 gap-2' })}>
                      <Image src={userProfile.avatarUrl} alt="" width={26} height={26} unoptimized className="size-6.5 shrink-0 rounded-full object-cover" />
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
    </header>
  );
}
