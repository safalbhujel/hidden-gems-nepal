import { createSupabaseServerClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { getCategories, getDistricts } from '@/lib/queries/places';
import {
  ProfileDashboard,
  type SubmittedPlaceItem,
  type SavedPlaceItem,
} from '@/components/profile/ProfileDashboard';

export const metadata = {
  title: 'HiddenGems Nepal | Explorer Profile',
  description: 'Your personal explorer profile, submitted gems, saved wishlist, and Himalayan achievements.',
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

  // Fetch profile, submitted places, saved places, and user reviews in parallel
  const [profileRes, placesRes, savedRes, reviewsRes, categories, districts] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, username, full_name, email, bio, avatar_url, created_at')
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
      .order('created_at', { ascending: false }),

    supabase
      .from('saved_places')
      .select(`
        place_id,
        created_at,
        places (
          id,
          name,
          slug,
          hidden_score,
          average_rating,
          review_count,
          districts ( name ),
          place_images ( image_url, sort_order )
        )
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),

    supabase
      .from('reviews')
      .select('id')
      .eq('user_id', user.id),
    getCategories(),
    getDistricts(),
  ]);

  // If user signed in via Google and has no avatar saved yet, automatically set it
  const rawGoogle = user.user_metadata?.avatar_url || user.user_metadata?.picture;
  const googlePic = typeof rawGoogle === 'string' && rawGoogle.trim() ? rawGoogle.trim() : null;
  if (profileRes.data && !profileRes.data.avatar_url && googlePic) {
    profileRes.data.avatar_url = googlePic;
    await supabase
      .from('profiles')
      .update({ avatar_url: googlePic, updated_at: new Date().toISOString() })
      .eq('id', user.id);
  }

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="container mx-auto max-w-6xl px-4 pt-8">
        <ProfileDashboard
          user={user}
          profile={profileRes.data}
          submittedPlaces={(placesRes.data || []) as unknown as SubmittedPlaceItem[]}
          savedPlaces={(savedRes.data || []) as unknown as SavedPlaceItem[]}
          reviewsCount={reviewsRes.data?.length || 0}
          categories={categories}
          districts={districts}
        />
      </div>
    </div>
  );
}
