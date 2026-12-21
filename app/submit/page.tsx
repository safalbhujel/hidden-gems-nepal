import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getCategories, getDistricts } from '@/lib/queries/places';
import { SubmitGemForm } from '@/components/places/SubmitGemForm';
import { getMapboxPublicToken } from '@/lib/maps/server';

export const metadata = {
  title: 'Share a Place',
  description: 'Submit a local place in Nepal with photos, directions, and tips for other travelers.',
};

export default async function SubmitGemPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?redirectedFrom=/submit');
  }

  // Fetch categories and districts in parallel
  const [categories, districts] = await Promise.all([
    getCategories(),
    getDistricts(),
  ]);

  return (
    <div className="min-h-screen bg-background pb-16">
      {/* Header */}
      <div className="trail-page-header">
        <div className="site-shell max-w-4xl">
          <h1 className="trail-heading">
            Share a Place
          </h1>
          <p className="mt-2 text-muted-foreground text-sm sm:text-base max-w-xl">
            Help other travelers find quiet spots across Nepal. Pick a spot on the map, tell us what makes it special, and share tips for getting there.
          </p>
        </div>
      </div>

      <div className="site-shell max-w-4xl pt-8">
        <SubmitGemForm categories={categories} districts={districts} mapboxToken={getMapboxPublicToken()} />
      </div>
    </div>
  );
}
