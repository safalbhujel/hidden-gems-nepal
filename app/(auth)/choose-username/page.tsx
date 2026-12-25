import { redirect } from 'next/navigation';
import { ProfileSetupForm } from '@/components/auth/ProfileSetupForm';
import { authDestination, localPath } from '@/lib/security/redirect';
import { getProfileSetup } from '@/lib/supabase/profile-setup';
import { getSafeServerUser } from '@/lib/supabase/server';

export default async function ChooseUsernamePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = localPath(authDestination((await searchParams).next));
  const { user } = await getSafeServerUser();
  if (!user) redirect('/login');

  const profile = await getProfileSetup(user.id);
  if (!profile || profile.profile_setup_completed_at) redirect(next);

  return (
    <div className="account-shell">
      <ProfileSetupForm next={next} username={profile.username ?? ''} />
    </div>
  );
}