import 'server-only';

import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export async function getProfileSetup(userId: string) {
  const { data, error } = await createSupabaseAdminClient().from('profiles')
    .select('username, avatar_url, profile_setup_completed_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) console.warn('[profile setup] Could not load profile', { code: error.code });
  return data;
}

export function profileSetupDestination(profile: Awaited<ReturnType<typeof getProfileSetup>>, destination: string) {
  return profile && !profile.profile_setup_completed_at
    ? `/choose-username?next=${encodeURIComponent(destination)}`
    : destination;
}
