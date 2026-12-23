import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig, supabaseCookieOptions } from "./public-config";

export function createSupabaseBrowserClient() {
  const { url, key } = getSupabasePublicConfig();
  return createBrowserClient(url, key, { cookieOptions: supabaseCookieOptions });
}

export async function signOutInBrowser(scope: 'local' | 'global') {
  const { error } = await createSupabaseBrowserClient().auth.signOut({ scope });
  if (error && scope === 'global') return { error: 'Could not sign out everywhere. Try again.' };

  try { localStorage.removeItem('hgn_cached_user'); } catch {}
  try { sessionStorage.removeItem('hgn_cached_user'); } catch {}
  window.dispatchEvent(new CustomEvent('hgn:auth-state-changed', { detail: {} }));
  return { success: true };
}
