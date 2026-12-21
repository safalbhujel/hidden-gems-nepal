import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { redirect } from 'next/navigation';
import { getCategories, getDistricts } from '@/lib/queries/places';
import { getGoogleAvatar } from '@/lib/constants/avatars';
import {
  ProfileDashboard,
  type SubmittedPlaceItem,
  type SavedPlaceItem,
} from '@/components/profile/ProfileDashboard';

export const metadata = {
  title: 'Your profile',
  description: 'See your places, find your saved spots, and edit your profile.',
};

export default async function ProfilePage() {
  const supabase = await createSupabaseServerClient();

  // Validate JWT session with Supabase server
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  // Pending-place images are not exposed by the session client's read policy.
  // Scope the server reads to this verified user's submissions and bookmarks.
  const catalog = createSupabaseAdminClient();

  // Fetch profile, submitted places, saved places, and user reviews in parallel
  const [profileRes, placesRes, savedRes, reviewsRes, categories, districts] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, username, full_name, email, bio, avatar_url, created_at')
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
      .in('places.status', ['APPROVED', 'PENDING'])
      .order('created_at', { ascending: false }),

    supabase
      .from('reviews')
      .select('id')
      .eq('user_id', user.id),
    getCategories(),
    getDistricts(),
  ]);

  return (
    <div className="site-shell max-w-6xl pt-5 pb-16 sm:pt-9 sm:pb-20">
        <ProfileDashboard
          user={user}
          profile={profileRes.data}
          googleAvatarUrl={getGoogleAvatar(user)}
          submittedPlaces={(placesRes.data || []) as unknown as SubmittedPlaceItem[]}
          savedPlaces={(savedRes.data || []) as unknown as SavedPlaceItem[]}
          submittedPlacesFailed={Boolean(placesRes.error)}
          savedPlacesFailed={Boolean(savedRes.error)}
          reviewsCount={reviewsRes.data?.length || 0}
          categories={categories}
          districts={districts}
        />
    </div>
  );
}
