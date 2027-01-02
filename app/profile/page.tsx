import { getSafeServerUser } from '@/lib/supabase/server';
import { SessionUnavailable } from '@/components/auth/SessionUnavailable';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { requireAdminMember } from '@/lib/operations/access';
import { getCategories, getDistricts } from '@/lib/queries/places';
import { getGoogleAvatar } from '@/lib/constants/avatars';
import { placeMediaUrl } from '@/lib/utils/place-media';
import { socialContactColumns } from '@/lib/profile-social-contact';
import { parseProfileName } from '@/lib/profile-identity';
import {
  ProfileDashboard,
  type SubmittedPlaceItem,
  type SavedPlaceItem,
} from '@/components/profile/ProfileDashboard';

export const metadata = {
  title: 'Your profile',
  description: 'See your places, find your saved spots, and edit your profile.',
};

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const initialTab = tab === 'saved' || tab === 'settings' ? tab : 'submissions';
  const { supabase, user, unavailable } = await getSafeServerUser();

  if (unavailable) return <SessionUnavailable />;
  if (!user) {
    redirect(initialTab === 'submissions' ? '/login' : `/login?redirectedFrom=${encodeURIComponent(`/profile?tab=${initialTab}`)}`);
  }

  // The account owner can also read a bio they have kept private.
  const catalog = createSupabaseAdminClient();

  // Fetch profile, submitted places, saved places, and user reviews in parallel
  const [profileRes, placesRes, savedRes, reviewsRes, categories, districts, showAdminConsole, closureRequest, sharedPlaces] = await Promise.all([
    catalog
      .from('profiles')
      .select(`id, username, full_name, bio, show_bio, avatar_url, profile_banner, created_at, ${socialContactColumns}`)
      .eq('id', user.id)
      .maybeSingle(),

    supabase
      .from('places')
      .select(`
        id,
        name,
        slug,
        status,
        hidden_score,
        created_at,
        description,
        why_special,
        category_id,
        district_id,
        best_season,
        budget,
        travel_tips,
        location,
        map_url,
        districts ( name ),
        place_images ( image_url, sort_order )
      `)
      .eq('submitted_by', user.id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false }),

    supabase
      .from('saved_places')
      .select(`
        place_id,
        created_at,
        places!inner (
          id,
          name,
          slug,
          description,
          hidden_score,
          average_rating,
          review_count,
          districts ( name ),
          place_images ( image_url, sort_order )
        )
      `)
      .eq('user_id', user.id)
      .eq('places.status', 'APPROVED')
      .is('places.deleted_at', null)
      .order('created_at', { ascending: false }),

    supabase
      .from('reviews')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id),
    getCategories(),
    getDistricts(),
    requireAdminMember(supabase).then(() => true, () => false),
    supabase.from('account_closure_requests').select('user_id').eq('user_id', user.id).maybeSingle(),
    supabase.from('places').select('id', { count: 'exact', head: true })
      .eq('submitted_by', user.id).in('status', ['APPROVED', 'PENDING'])
      .is('deleted_at', null)
      .or('status.eq.APPROVED,show_pending_details.eq.true'),
  ]);

  if (profileRes.data && !parseProfileName(profileRes.data.full_name)) {
    const next = initialTab === 'submissions' ? '/profile' : `/profile?tab=${initialTab}`;
    redirect(`/choose-username?next=${encodeURIComponent(next)}`);
  }

  return (
    <div className="site-shell max-w-6xl pt-5 pb-16 sm:pt-9 sm:pb-20">
        {showAdminConsole && (
          <div className="mb-4 flex justify-end">
            <Link href="/admin" target="_blank" rel="noopener noreferrer" prefetch={false} className={buttonVariants({ variant: 'outline' })}>
              <ShieldCheck aria-hidden="true" /> Admin console <span className="sr-only"> (opens in a new tab)</span>
            </Link>
          </div>
        )}
        <ProfileDashboard
          key={initialTab}
          initialTab={initialTab}
          user={{ id: user.id, email: user.email, user_metadata: {
            username: user.user_metadata?.username,
            full_name: user.user_metadata?.full_name,
          } }}
          profile={profileRes.data ? { ...profileRes.data, email: user.email ?? null } : null}
          pendingEmail={user.new_email}
          closureStatus={closureRequest.error ? 'unavailable' : closureRequest.data ? 'pending' : 'available'}
          googleAvatarUrl={getGoogleAvatar(user)}
          submittedPlaces={((placesRes.data ?? []) as unknown as SubmittedPlaceItem[]).map(withMedia)}
          savedPlaces={((savedRes.data ?? []) as unknown as SavedPlaceItem[]).map((item) => ({
            ...item,
            places: Array.isArray(item.places) ? item.places.map(withMedia) : item.places && withMedia(item.places),
          }))}
          submittedPlacesFailed={Boolean(placesRes.error)}
          savedPlacesFailed={Boolean(savedRes.error)}
          reviewsCount={reviewsRes.count ?? 0}
          sharedPlacesCount={sharedPlaces.count ?? 0}
          categories={categories}
          districts={districts}
        />
    </div>
  );
}

function withMedia<T extends { id: string; place_images?: { image_url: string }[] | null }>(place: T): T {
  return { ...place, place_images: place.place_images?.map((image) => ({
    ...image,
    image_url: placeMediaUrl(place.id, image.image_url),
  })) ?? [] };
}
