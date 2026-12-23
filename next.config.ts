import type { NextConfig } from 'next'
import { getSupabasePublicConfig } from './lib/supabase/public-config'

const configuredSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseStorage = configuredSupabaseUrl && URL.canParse(configuredSupabaseUrl) ? new URL(configuredSupabaseUrl) : null
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), payment=(), usb=()' },
]

// Inspect browser-bound settings before Next.js inlines their values.
getSupabasePublicConfig()
const publicMapToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
if (publicMapToken && !publicMapToken.trim().startsWith('pk.')) throw new Error('The Mapbox browser token must be public')

if (process.env.NODE_ENV === 'production') {
  securityHeaders.push({ key: 'Strict-Transport-Security', value: 'max-age=31536000' })
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  productionBrowserSourceMaps: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  experimental: {
    serverActions: { bodySizeLimit: '4mb' },
  },
  images: {
    qualities: [75, 90],
    localPatterns: ['/hero/**', '/avatars/**', '/icons/**', '/_next/static/media/**'].map((pathname) => ({ pathname, search: '' })),
    maximumRedirects: 0,
    dangerouslyAllowLocalIP: false,
    dangerouslyAllowSVG: false,
    remotePatterns: [
      new URL('https://lh3.googleusercontent.com/grass-cs/**'),
      ...(supabaseStorage ? [new URL('/storage/v1/object/public/**', supabaseStorage)] : []),
      { protocol: 'https', hostname: 'images.unsplash.com', port: '' },
    ],
  },
}

export default nextConfig
