// Keep the same host-only cookie across deployments. Supabase SSR supplies the
// persistent lifetime on sign-in/refresh and expires every chunk on sign-out.
export const supabaseCookieOptions = {
  path: '/',
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
} as const

export function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key || key.startsWith('sb_secret_')) throw new Error('Invalid public Supabase configuration')
  const endpoint = new URL(url)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)
  if ((endpoint.protocol !== 'https:' && !(local && endpoint.protocol === 'http:')) ||
    endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) {
    throw new Error('The Supabase URL must be an HTTPS origin or a local development origin')
  }
  if (!key.startsWith('sb_publishable_')) {
    let role: unknown
    try {
      const claims = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      role = JSON.parse(atob(claims)).role
    } catch {
      throw new Error('Invalid legacy public Supabase key')
    }
    if (role !== 'anon') throw new Error('The Supabase browser key must use the anon role')
  }
  return { url: endpoint.origin, key }
}
