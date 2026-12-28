import 'server-only';

import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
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
 * - Skips remote Supabase auth checks when no `sb-` auth cookie exists (0ms fast path).
 * - Deduplicates across RootLayout + Page in the same render via React `cache()`.
 * - Fails open (`null` user) cleanly if Supabase Auth hits transient 525/SSL/timeout errors.
 */
export const getSafeServerUser = cache(async (): Promise<{
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  user: User | null;
}> => {
  const cookieStore = await cookies();
  const hasAuthCookie = cookieStore
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-"));

  const supabase = await createSupabaseServerClient();

  if (!hasAuthCookie) {
    return { supabase, user: null };
  }

  try {
    const authResult = await Promise.race([
      supabase.auth.getUser(),
      new Promise<{ data: { user: null }; error: Error }>((resolve) =>
        setTimeout(
          () =>
            resolve({
              data: { user: null },
              error: new Error("Supabase auth lookup timed out"),
            }),
          SUPABASE_AUTH_TIMEOUT_MS
        )
      ),
    ]);

    return { supabase, user: authResult.data?.user ?? null };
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
  return username ? { username, avatarUrl } : null;
});
