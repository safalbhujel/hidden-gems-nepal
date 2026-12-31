import 'server-only';

import { cache } from "react";
import { createServerClient, isChunkLike } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import { createTimedSupabaseFetch } from "@/lib/supabase/fetch";
import { getGoogleAvatar, resolveUserAvatar } from "@/lib/constants/avatars";
import { getSupabasePublicConfig, supabaseCookieOptions } from "./public-config";

const SUPABASE_AUTH_TIMEOUT_MS = 3500;
const fetchWithTimeout = createTimedSupabaseFetch({
  authTimeoutMs: SUPABASE_AUTH_TIMEOUT_MS,
  authEmailTimeoutMs: 15000,
  readTimeoutMs: 4500,
  writeTimeoutMs: 15000,
  retryTransientReads: true,
  retryTimedOutReads: true,
  retryDelayMs: 150,
});

export function sessionCookies(store: Awaited<ReturnType<typeof cookies>>) {
  const { url } = getSupabasePublicConfig();
  const key = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
  return store.getAll().filter(({ name, value }) => value && isChunkLike(name, key));
}

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  const { url, key } = getSupabasePublicConfig();

  return createServerClient(
    url,
    key,
    {
      cookieOptions: supabaseCookieOptions,
      global: {
        fetch: fetchWithTimeout,
      },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing sessions.
          }
        },
      },
    }
  );
}

export async function getActiveUser(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  const session = await supabase.rpc('ops_active_session');
  return !session.error && session.data === true ? user : null;
}

/**
 * Per-request deduplicated, timeout-safe server user lookup.
 * - Skips remote checks when there is no session cookie (including PKCE-only requests).
 * - Deduplicates across RootLayout + Page in the same render via React `cache()`.
 * - Never renders a signed-in identity if the live session cannot be confirmed.
 */
export const getSafeServerUser = cache(async (): Promise<{
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  user: User | null;
}> => {
  const cookieStore = await cookies();
  const hasAuthCookie = sessionCookies(cookieStore).length > 0;

  const supabase = await createSupabaseServerClient();

  if (!hasAuthCookie) {
    return { supabase, user: null };
  }

  try {
    return { supabase, user: await getActiveUser(supabase) };
  } catch {
    return { supabase, user: null };
  }
});

export const getServerUserProfile = cache(async () => {
  const { supabase, user } = await getSafeServerUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("username, avatar_url")
    .eq("id", user.id)
    .maybeSingle();
  const metadataName = user.user_metadata?.username;
  const username = profile?.username
    || (typeof metadataName === "string" ? metadataName : null)
    || user.email?.split("@")[0];
  const { avatarUrl } = resolveUserAvatar(profile?.avatar_url, getGoogleAvatar(user));
  return username ? { id: user.id, username, avatarUrl } : null;
});
