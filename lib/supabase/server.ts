import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import { createTimedSupabaseFetch } from "@/lib/supabase/fetch";

const SUPABASE_AUTH_TIMEOUT_MS = 3500;
const fetchWithTimeout = createTimedSupabaseFetch({
  authTimeoutMs: SUPABASE_AUTH_TIMEOUT_MS,
  readTimeoutMs: 4500,
  writeTimeoutMs: 15000,
  retryTransientReads: true,
  retryTimedOutReads: true,
  retryDelayMs: 150,
});

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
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
  } catch (err) {
    console.warn("[getSafeServerUser] Falling back cleanly:", err);
    return { supabase, user: null };
  }
});
