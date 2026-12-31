export const siteOrigin = 'https://hiddengemsnepal.vercel.app'

// Only a local development server can start an OAuth flow on a different origin.
export function appOrigin(host: string | null) {
  if (process.env.VERCEL !== '1' && host && /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host) && URL.canParse(`http://${host}`)) {
    return `http://${host}`
  }
  return siteOrigin
}

export function canonicalTarget(host: string | null, path: string, search: string) {
  const target = new URL(appOrigin(host))
  if (target.host === host?.toLowerCase()) return null

  // Never relay an authorization code or tokens from a different cookie origin.
  const params = new URLSearchParams(search)
  if (path === '/auth/callback' || ['code', 'access_token', 'refresh_token', 'token_hash'].some(key => params.has(key))) {
    target.pathname = '/login'
    target.searchParams.set('error', 'Please sign in again on this site.')
  } else {
    target.pathname = path
    target.search = search
  }
  return target
}
