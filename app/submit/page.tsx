import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getCategories, getDistricts } from '@/lib/queries/places';
import { SubmitGemForm } from '@/components/places/SubmitGemForm';

export const metadata = {
  title: 'HiddenGems Nepal | Share a Place',
  description:
    'Share a quiet, special place in Nepal with other travelers. Our local team reviews every spot before publishing.',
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
        <SubmitGemForm categories={categories} districts={districts} />
      </div>
    </div>
  );
}
