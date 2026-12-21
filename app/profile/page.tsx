import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { requireAdminMember } from '@/lib/operations/access';
import { getCategories, getDistricts } from '@/lib/queries/places';
import { getGoogleAvatar } from '@/lib/constants/avatars';
import { placeMediaUrl } from '@/lib/utils/place-media';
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
  const initialTab = (await searchParams).tab === 'saved' ? 'saved' : 'submissions';
  const supabase = await createSupabaseServerClient();

  // Validate JWT session with Supabase server
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(initialTab === 'saved' ? '/login?redirectedFrom=%2Fprofile%3Ftab%3Dsaved' : '/login');
  }

  // Pending-place images are not exposed by the session client's read policy.
  // Scope the server reads to this verified user's submissions and bookmarks.
  const catalog = createSupabaseAdminClient();

  // Fetch profile, submitted places, saved places, and user reviews in parallel
  const [profileRes, placesRes, savedRes, reviewsRes, categories, districts, showAdminConsole] = await Promise.all([
    catalog
      .from('profiles')
      .select('id, username, full_name, bio, avatar_url, created_at')
      .eq('id', user.id)
      .maybeSingle(),

    catalog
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
      .order('created_at', { ascending: false }),

    catalog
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
      .order('created_at', { ascending: false }),

    supabase
      .from('reviews')
      .select('id')
      .eq('user_id', user.id),
    getCategories(),
    getDistricts(),
    requireAdminMember(supabase).then(() => true, () => false),
  ]);

  return (
    <div className="site-shell max-w-6xl pt-5 pb-16 sm:pt-9 sm:pb-20">
        {showAdminConsole && (
          <div className="mb-4 flex justify-end">
            <Link href="/admin" prefetch={false} className={buttonVariants({ variant: 'outline' })}>
              <ShieldCheck aria-hidden="true" /> Admin console
            </Link>
          </div>
        )}
        <ProfileDashboard
          key={initialTab}
          initialTab={initialTab}
          user={user}
          profile={profileRes.data ? { ...profileRes.data, email: user.email ?? null } : null}
          googleAvatarUrl={getGoogleAvatar(user)}
          submittedPlaces={((placesRes.data ?? []) as unknown as SubmittedPlaceItem[]).map(withMedia)}
          savedPlaces={((savedRes.data ?? []) as unknown as SavedPlaceItem[]).map((item) => ({
            ...item,
            places: Array.isArray(item.places) ? item.places.map(withMedia) : item.places && withMedia(item.places),
          }))}
          submittedPlacesFailed={Boolean(placesRes.error)}
          savedPlacesFailed={Boolean(savedRes.error)}
          reviewsCount={reviewsRes.data?.length || 0}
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
