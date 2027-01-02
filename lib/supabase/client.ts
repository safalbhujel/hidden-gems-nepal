import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig, supabaseCookieOptions } from "./public-config";

export function createSupabaseBrowserClient() {
  const { url, key } = getSupabasePublicConfig();
  return createBrowserClient(url, key, {
    cookieOptions: supabaseCookieOptions,
    auth: {
      persistSession: true,
      autoRefreshToken: typeof window !== 'undefined',
      // Only the server callback may exchange a Google authorization code.
      detectSessionInUrl: false,
    },
  });
}

export async function signOutInBrowser(scope: 'local' | 'global') {
  const { error } = await createSupabaseBrowserClient().auth.signOut({ scope });
  if (error) return { error: scope === 'global' ? 'Could not sign out everywhere. Try again.' : 'Sign-out could not be confirmed. Try again.' };

  try { localStorage.removeItem('hgn_cached_user'); } catch {}
  try { sessionStorage.removeItem('hgn_cached_user'); } catch {}
  return { success: true };
}
