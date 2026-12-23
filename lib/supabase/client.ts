import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig, supabaseCookieOptions } from "./public-config";

export function createSupabaseBrowserClient() {
  const { url, key } = getSupabasePublicConfig();
  return createBrowserClient(url, key, { cookieOptions: supabaseCookieOptions });
}
