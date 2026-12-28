import 'server-only';

import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { parseProfileName } from '@/lib/profile-identity';

export async function getProfileSetup(userId: string) {
  const { data, error } = await createSupabaseAdminClient().from('profiles')
    .select('username, full_name, avatar_url, profile_setup_completed_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) console.warn('[profile setup] Could not load profile', { code: error.code });
  return data;
}

export function needsProfileSetup(profile: { profile_setup_completed_at: string | null; full_name: string | null }) {
  return !profile.profile_setup_completed_at || !parseProfileName(profile.full_name);
}

export function profileSetupDestination(profile: Awaited<ReturnType<typeof getProfileSetup>>, destination: string) {
  return profile && needsProfileSetup(profile)
    ? `/choose-username?next=${encodeURIComponent(destination)}`
    : destination;
}
