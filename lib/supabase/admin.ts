import 'server-only';

import { createClient } from '@supabase/supabase-js';
import { createTimedSupabaseFetch } from '@/lib/supabase/fetch';

const adminFetch = createTimedSupabaseFetch({
  authTimeoutMs: 3500,
  readTimeoutMs: 4500,
  writeTimeoutMs: 15000,
  retryTransientReads: true,
  retryTimedOutReads: true,
  retryDelayMs: 150,
});

/**
 * Server-only privileged Supabase client for administrative operations.
 * Bypasses RLS using the SUPABASE_SERVICE_ROLE_KEY to perform content moderation,
 * status transitions, and system telemetry queries.
 */
export function getSupabaseServerKey() {
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || key.startsWith('sb_publishable_')) throw new Error('Missing private Supabase key');
  return key;
}

export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error('Missing Supabase URL');

  return createClient(url, getSupabaseServerKey(), {
    global: {
      fetch: adminFetch,
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
