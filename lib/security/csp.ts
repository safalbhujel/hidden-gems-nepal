import { socialFrameOrigins } from '@/lib/utils/social-embed'
import { SATELLITE_IMAGERY_ORIGIN } from '@/lib/constants/maps'

export function contentSecurityPolicy(nonce: string) {
  const development = process.env.NODE_ENV === 'development'
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseOrigin = supabaseUrl && URL.canParse(supabaseUrl) ? new URL(supabaseUrl).origin : ''
  const connect = ['connect-src', "'self'", supabaseOrigin, 'https://*.mapbox.com', SATELLITE_IMAGERY_ORIGIN, development ? 'ws:' : '']

  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: http: data: blob:",
    "font-src 'self'",
    "media-src 'self' https: http: blob:",
    connect.filter(Boolean).join(' '),
    "worker-src 'self' blob:",
    `frame-src ${Object.values(socialFrameOrigins).join(' ')}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}
