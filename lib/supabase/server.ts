import 'server-only';

import { cache } from "react";
import { createServerClient, isChunkLike } from "@supabase/ssr";
import { cookies } from "next/headers";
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

export function sessionCookies(store: { getAll(): { name: string; value: string }[] }) {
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

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export function sessionCheckUnavailable(error: { status?: number } | null) {
  return !!error && ![400, 401, 403].includes(error.status ?? 0);
}

async function checkActiveSession(supabase: ServerClient) {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return { user: null, unavailable: sessionCheckUnavailable(error) };
  }

  // This stable, read-only RPC can use the same transient retry as other reads.
  const session = await supabase.rpc('ops_active_session', {}, { get: true });
  if (session.error) return { user: null, unavailable: ![401, 403].includes(session.status) };
  return { user: session.data === true ? user : null, unavailable: false };
}

export async function getActiveUser(supabase: ServerClient) {
  return (await checkActiveSession(supabase)).user;
}

/**
 * Per-request deduplicated, timeout-safe server user lookup.
 * - Skips remote checks when there is no session cookie (including PKCE-only requests).
 * - Deduplicates across RootLayout + Page in the same render via React `cache()`.
 * - Never renders a signed-in identity if the live session cannot be confirmed.
 */
export const getSafeServerUser = cache(async () => {
  const cookieStore = await cookies();
  const hasAuthCookie = sessionCookies(cookieStore).length > 0;

  const supabase = await createSupabaseServerClient();

  if (!hasAuthCookie) {
    return { supabase, user: null, unavailable: false };
  }

  try {
    return { supabase, ...await checkActiveSession(supabase) };
  } catch {
    return { supabase, user: null, unavailable: true };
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
