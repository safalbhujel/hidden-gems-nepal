import { redirect } from 'next/navigation';
import { ProfileSetupForm } from '@/components/auth/ProfileSetupForm';
import { parseProfileName } from '@/lib/profile-identity';
import { authDestination, localPath } from '@/lib/security/redirect';
import { getProfileSetup, needsProfileSetup } from '@/lib/supabase/profile-setup';
import { getSafeServerUser } from '@/lib/supabase/server';

export default async function ChooseUsernamePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = localPath(authDestination((await searchParams).next));
  const { user } = await getSafeServerUser();
  if (!user) redirect('/login');

  const profile = await getProfileSetup(user.id);
  if (!profile || !needsProfileSetup(profile)) redirect(next);

  const fullName = parseProfileName(profile.full_name) ?? parseProfileName(user.user_metadata?.full_name) ?? '';

  return (
    <div className="account-shell">
      <ProfileSetupForm next={next} username={profile.username ?? ''} fullName={fullName} />
    </div>
  );
}
