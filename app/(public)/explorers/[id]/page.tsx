import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { UserAvatar } from '@/components/ui/user-avatar';
import { ProfilePlacePhoto } from '@/components/profile/ProfilePlacePhoto';
import { ProfileBanner } from '@/components/profile/ProfileBanner';
import { SocialContactLinks } from '@/components/profile/SocialContactLinks';
import { VerificationBadge } from '@/components/places/PlaceVerification';
import { resolveUserAvatar } from '@/lib/constants/avatars';
import { getExplorerAchievements } from '@/lib/profile-achievements';
import { explorerHref, explorerName } from '@/lib/profile-identity';
import { getPlaceContributorContacts } from '@/lib/queries/places';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getSafeServerUser } from '@/lib/supabase/server';
import { placeMediaUrl } from '@/lib/utils/place-media';
import { getProfilePlacePhotos } from '@/lib/utils/media';

interface ExplorerPageProps {
  params: Promise<{ id: string }>;
}

const getExplorer = cache(async (id: string) => {
  if (!explorerHref(id)) notFound();

  // The bio remains server-side until its owner enables public visibility.
  const { data, error } = await createSupabaseAdminClient().from('profiles')
    .select('id, username, full_name, avatar_url, profile_banner, bio, show_bio')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error('Could not load the explorer profile', { cause: error });
  if (!data) notFound();

  return {
    id: data.id,
    username: data.username,
    full_name: data.full_name,
    avatar_url: data.avatar_url,
    profile_banner: data.profile_banner,
    bio: data.show_bio ? data.bio?.trim() : null,
  };
});

export async function generateMetadata({ params }: ExplorerPageProps): Promise<Metadata> {
  const explorer = await getExplorer((await params).id);
  return { title: explorerName(explorer), description: 'Explore this member’s public contributions on HiddenGems Nepal.' };
}

export default async function ExplorerPage({ params }: ExplorerPageProps) {
  const { id } = await params;
  const [explorer, { supabase, user }] = await Promise.all([getExplorer(id), getSafeServerUser()]);
  const name = explorerName(explorer);
  const { avatarUrl } = resolveUserAvatar(explorer.avatar_url);
  const [places, verified, ratings, contacts] = await Promise.all([
    createSupabaseAdminClient().from('places')
      .select('id, name, slug, status, place_images ( image_url, sort_order )', { count: 'exact' })
      .eq('submitted_by', explorer.id).in('status', ['APPROVED', 'PENDING'])
      .is('deleted_at', null)
      .or('status.eq.APPROVED,show_pending_details.eq.true')
      .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(8),
    supabase.from('places').select('id', { head: true, count: 'exact' })
      .eq('submitted_by', explorer.id).eq('status', 'APPROVED').is('deleted_at', null),
    supabase.from('reviews')
      .select('id, places!inner ( id )', { head: true, count: 'exact' })
      .eq('user_id', explorer.id).eq('places.status', 'APPROVED').is('places.deleted_at', null),
    user ? getPlaceContributorContacts(supabase, [explorer.id]) : null,
  ]);

  const publicPlaces = places.count ?? 0;
  const publicRatings = ratings.count ?? 0;
  const { badges } = getExplorerAchievements({ shared: publicPlaces, approved: verified.count ?? 0, reviews: publicRatings });
  const earned = badges.filter((badge) => badge.earned);

  return (
    <div className="site-shell max-w-5xl space-y-8 py-7 sm:space-y-10 sm:py-12">
      <header className="overflow-hidden rounded-3xl border bg-card">
        <ProfileBanner banner={explorer.profile_banner} />
        <div className="px-5 pt-3 pb-5 sm:px-8 sm:pt-4 sm:pb-8">
          <div className="flex flex-wrap items-start gap-4 sm:gap-6">
            <UserAvatar src={avatarUrl} loading="eager" className="z-1 -mt-10 size-20 rounded-2xl ring-4 ring-card sm:size-24" />
            <div className="min-w-0 flex-1 space-y-2 pt-1">
              <h1 className="trail-heading wrap-anywhere">{name}</h1>
              {explorer.username && name !== `@${explorer.username}` && <p className="text-sm text-muted-foreground">@{explorer.username}</p>}
              {!explorer.username && <p className="text-sm text-muted-foreground">No username shared</p>}
              {user?.id === explorer.id && <Link href="/profile?tab=settings" className="trail-text-link text-sm">Edit profile</Link>}
            </div>
          </div>
          <dl className="mt-5 flex flex-wrap gap-x-9 gap-y-3 border-t pt-4 text-sm">
            <div><dt className="text-muted-foreground">Shared places</dt><dd className="text-lg font-semibold tabular-nums">{places.error ? '—' : publicPlaces}</dd></div>
            <div><dt className="text-muted-foreground">Ratings</dt><dd className="text-lg font-semibold tabular-nums">{ratings.error ? '—' : publicRatings}</dd></div>
          </dl>
        </div>
      </header>

      <div className="grid gap-3 md:grid-cols-2">
        <section aria-labelledby="explorer-about" className="space-y-2 rounded-2xl border bg-card p-4 sm:p-5">
          <h2 id="explorer-about" className="text-xl font-semibold">About</h2>
          <p className="max-w-prose text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere text-muted-foreground">
            {explorer.bio || 'No public bio yet.'}
          </p>
        </section>
        <section aria-labelledby="explorer-social" className="space-y-2 rounded-2xl border bg-card p-4 sm:p-5">
          <h2 id="explorer-social" className="text-xl font-semibold">Social links</h2>
          <SocialContactLinks contact={contacts?.[explorer.id]} name={name} emptyLabel={user ? 'Not shared' : '—'} />
          {!user && (
            <Link className="trail-text-link text-sm" href={`/login?redirectedFrom=${encodeURIComponent(`/explorers/${explorer.id}`)}`}>
              Sign in to view shared social links
            </Link>
          )}
        </section>
      </div>

      <section aria-labelledby="explorer-achievements" className="space-y-3">
        <h2 id="explorer-achievements" className="text-xl font-semibold">Achievements</h2>
        {earned.length > 0 ? (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {earned.map(({ name: badge, hint, icon: Icon }) => (
              <li key={badge} className="flex items-center gap-3 rounded-xl border bg-card p-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary-ink"><Icon aria-hidden="true" className="size-5" /></span>
                <span><strong className="block text-sm">{badge}</strong><span className="text-xs text-muted-foreground">{hint}</span></span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">{places.error || verified.error || ratings.error ? 'Achievements could not be loaded.' : 'No public achievements yet.'}</p>}
      </section>

      <section aria-labelledby="explorer-places" className="space-y-3">
        <h2 id="explorer-places" className="text-xl font-semibold">Shared places</h2>
        {places.error ? <p className="text-sm text-muted-foreground">Places could not be loaded.</p> : places.data?.length ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {places.data.map((place) => {
              const photos = getProfilePlacePhotos((place.place_images ?? []).map(({ image_url, sort_order }) => ({
                image_url: placeMediaUrl(place.id, image_url), sort_order,
              })));
              return <li key={place.id}>
                <Link href={`/places/${place.slug}`} prefetch={false} className="group block h-full overflow-hidden rounded-xl border bg-card hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-primary-ink">
                  <div className="gem-card-media">
                    <ProfilePlacePhoto photos={photos} name={place.name} decorative />
                    {place.status === 'PENDING' && <span className="absolute top-2 right-2 rounded-md bg-card"><VerificationBadge pending /></span>}
                  </div>
                  <div className="flex h-16 items-center justify-between gap-2 px-4 text-sm leading-5 font-semibold group-hover:text-primary-ink">
                    <span className="min-w-0 line-clamp-2 wrap-anywhere">{place.name}</span><ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                  </div>
                </Link>
              </li>;
            })}
          </ul>
        ) : <p className="text-sm text-muted-foreground">No places shared yet.</p>}
      </section>
    </div>
  );
}
