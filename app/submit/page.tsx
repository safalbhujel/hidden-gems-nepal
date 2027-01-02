import { redirect } from 'next/navigation';
import { getSafeServerUser } from '@/lib/supabase/server';
import { SessionUnavailable } from '@/components/auth/SessionUnavailable';
import { getCategories, getDistricts } from '@/lib/queries/places';
import { SubmitGemForm } from '@/components/places/SubmitGemForm';
import { getMapboxPublicToken } from '@/lib/maps/server';

export const metadata = {
  title: 'Share a Place',
  description: 'Submit a local place in Nepal with photos, directions, and tips for other travelers.',
};

export default async function SubmitGemPage() {
  const { user, unavailable } = await getSafeServerUser();

  if (unavailable) return <SessionUnavailable />;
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
        </div>
      </div>

      <div className="site-shell max-w-4xl pt-8">
        <SubmitGemForm categories={categories} districts={districts} mapboxToken={getMapboxPublicToken()} />
      </div>
    </div>
  );
}
