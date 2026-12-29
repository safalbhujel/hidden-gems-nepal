// Crawl hints only. The proxy still enforces access, and media remains reachable for previews.
import type { MetadataRoute } from 'next'
import { origin } from '@/lib/seo'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/moderation', '/auth/', '/profile', '/submit'] },
    sitemap: origin + '/sitemap.xml',
  }
}
