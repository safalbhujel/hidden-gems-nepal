# HiddenGems Nepal · Search and launch guide

Prepared against safalbhujel/hidden-gems-nepal at 90379559dcd9052c2426bee09ffc5efbb6516f36. Zero functional changes to existing business logic. No dependency, font, UI, schema, auth, query implementation, moderation or proxy edits. The sitemap makes a separate anonymous read. No live database was accessed.

## Apply once

On a clean branch based on this revision, save the patch in the repository root. Skip these commands if using the already modified workspace.

```sh
# Check the search-only changes before applying them. No database operations.
git apply --check HiddenGems-Nepal.patch
git apply HiddenGems-Nepal.patch
git diff --check
```

If the check fails, resolve the version mismatch before applying. The following sections show exact unified diffs for existing files and complete contents for new ones. Plus and minus markers belong to the patch only. JSON requires the explanatory comment outside its code block.

## Why these decisions matter

- A search for a named place benefits from the district and category, especially when names repeat across Nepal. Use natural language in titles and descriptions. No keyword stuffing or meta keywords. Existing slugs remain unchanged.
- The homepage owns its canonical. Filtered searches do not inherit a blanket homepage or Explore canonical. Review district traffic in Search Console before expanding landing pages. Prioritize districts with original photos, useful directions, seasonal advice and enough approved entries. Avoid publishing 77 nearly identical pages.
- Only approved places get Place JSON-LD. The page already parses PostGIS. The record has no verified municipality field, so the address uses district and NP. When a public municipality field is available, map it to addressLocality. Ratings match the visible five-point average and count. Generic Place markup does not guarantee Google review stars.
- The sitemap excludes missing /about and login-only /submit. Add each only when it returns a public, canonical 200 with useful content. Remove the /submit crawler exclusion if it becomes public. Keep the sitemap under 50,000 URLs and 50 MB uncompressed. Split it before either limit. Monitor latency and anonymous row visibility.
- Preserve the existing Geist next/font setup to prevent visual changes. No new in-page images. For a future approved UI change, use next/image with measured sizes, intrinsic dimensions or a sized fill container, and preload only for a known LCP hero on Next 16. The earlier priority prop is deprecated. Social tags reference URLs directly.

## Social card plan

The implemented fallback uses the first photo through the existing media URL, then the existing 1200 × 630 Gokyo preview. Share titles carry the place name. For a future branded composite, add a dedicated Next ImageResponse endpoint keyed by slug. Read only anonymous, approved, non-deleted records. Resolve only the verified cover from the controlled storage bucket, with size and time limits. Never accept a caller-supplied image URL. Render a 1200 × 630 cover, a dark gradient, the place name and district in a font supporting Nepali, and a #FF8500 underline. Return the existing card on missing imagery. Keep responses private and uncached until moderation invalidation is verified. Test both platforms before pointing approved social tags at this endpoint.

## File changes

### `app/(public)/explore/page.tsx`

```diff
diff --git a/app/(public)/explore/page.tsx b/app/(public)/explore/page.tsx
index 09a6d75..67e31ee 100644
--- a/app/(public)/explore/page.tsx
+++ b/app/(public)/explore/page.tsx
@@ -1,3 +1,4 @@
+import { pageMetadata } from '@/lib/seo'
 import { Suspense } from 'react'
 import type { Metadata } from 'next'
 import Form from 'next/form'
@@ -13,18 +14,22 @@ import { ExploreFilterSubmit, ExploreViewNavigation } from '@/components/places/
 import type { SortOption, Category, District, VerificationFilter } from '@/lib/types/places'
 
 export async function generateMetadata({ searchParams }: { searchParams: Promise<ExploreParams> }): Promise<Metadata> {
-  const { view } = await searchParams
-  if (first(view) === 'map') {
-    return {
-      title: 'Interactive Map of Nepal',
-      description: 'Find locally shared places on the map of Nepal, preview each pin, and get directions.',
-    }
+  // Keep filtered results distinct. These tags do not change search or map behavior.
+  const params = await searchParams
+  const filtered = Object.keys(params).some(key => key !== 'view')
+  if (first(params.view) === 'map') {
+    return pageMetadata(
+      'Interactive Map of Nepal',
+      'Find locally shared places on the map of Nepal, preview each pin, and get directions.',
+      filtered ? undefined : '/explore?view=map',
+    )
   }
 
-  return {
-    title: 'Explore Places in Nepal',
-    description: 'Find quiet waterfalls, local cafés, viewpoints, and peaceful trails across Nepal. Filter by category or district.',
-  }
+  return pageMetadata(
+    'Explore Places in Nepal',
+    'Find quiet waterfalls, local cafés, viewpoints, and peaceful trails across Nepal. Filter by category or district.',
+    filtered ? undefined : '/explore',
+  )
 }
 
 type ExploreParams = Record<string, string | string[] | undefined>
```

### `app/(public)/faq/page.tsx`

```diff
diff --git a/app/(public)/faq/page.tsx b/app/(public)/faq/page.tsx
index 6f50f13..b95a4d9 100644
--- a/app/(public)/faq/page.tsx
+++ b/app/(public)/faq/page.tsx
@@ -1,12 +1,15 @@
+import { pageMetadata } from '@/lib/seo'
 import Link from 'next/link'
 import { ArrowUpRight, Compass, Mail, MapPinPlus, Settings2, ShieldCheck } from 'lucide-react'
 import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger } from '@/components/ui/accordion'
 import { contact } from '@/lib/constants/contact'
 
-export const metadata = {
-  title: 'Frequently Asked Questions',
-  description: 'Learn how to explore Nepal, save places, add photos and videos, and track a submission on HiddenGems Nepal.',
-}
+// Add a canonical and social preview without changing the FAQ.
+export const metadata = pageMetadata(
+  'Frequently Asked Questions',
+  'Learn how to explore Nepal, save places, add photos and videos, and track a submission on HiddenGems Nepal.',
+  '/faq',
+)
 
 const topics = [
   {
```

### `app/(public)/places/[slug]/page.tsx`

```diff
diff --git a/app/(public)/places/[slug]/page.tsx b/app/(public)/places/[slug]/page.tsx
index 2f0791e..d1756a3 100644
--- a/app/(public)/places/[slug]/page.tsx
+++ b/app/(public)/places/[slug]/page.tsx
@@ -1,3 +1,4 @@
+import { approvedMetadata, placeJsonLd } from '@/lib/seo'
 import { notFound } from 'next/navigation'
 import Link from 'next/link'
 import { headers } from 'next/headers'
@@ -45,11 +46,15 @@ export async function generateMetadata({ params }: PlaceDetailsPageProps): Promi
 
   if (!place || (place.status !== 'APPROVED' && !(place.status === 'PENDING' && place.show_pending_details))) {
     return {
+      robots: { index: false, follow: false },
       title: 'Place not found',
       description: 'Browse HiddenGems Nepal to find local places, viewpoints, and trails.',
     }
   }
 
+  // Enhance approved results only. Preserve the existing pending share preview.
+  if (place.status === 'APPROVED') return approvedMetadata(place)
+
   const coverImage = place.place_images[0]?.image_url
   const summary = place.description?.trim() || place.why_special?.trim() || `Find local tips and location details for ${place.name}.`
   const description = summary.replace(/\s+/g, ' ').slice(0, 160).trim()
@@ -135,6 +140,14 @@ export default async function PlaceDetailsPage({ params }: PlaceDetailsPageProps
 
   return (
     <div className="place-detail min-h-screen bg-background">
+      {/* Search markup only, using the same public data and CSP nonce as the page. */}
+      {isApproved && (
+        <script
+          type="application/ld+json"
+          nonce={requestHeaders.get('x-nonce') ?? undefined}
+          dangerouslySetInnerHTML={{ __html: placeJsonLd(place) }}
+        />
+      )}
       {/* ── Back navigation bar ──────────────────────────────────────────── */}
       <div className="place-detail-toolbar sticky top-[var(--site-header-height)] z-30 border-b bg-background">
         <div className="site-shell py-3 flex items-center justify-between gap-3">
```

### `app/layout.tsx`

```diff
diff --git a/app/layout.tsx b/app/layout.tsx
index b9f7879..7c1b0a3 100644
--- a/app/layout.tsx
+++ b/app/layout.tsx
@@ -1,3 +1,4 @@
+import { brand, homeTitle, homeDescription, origin, social } from "@/lib/seo"
 import type { Metadata } from "next";
 import "./globals.css";
 import { ThemeProvider } from "@/components/theme-provider";
@@ -13,14 +14,12 @@ import { headers } from "next/headers";
 
 const geist = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
 
+// Global SEO defaults only. Child routes own their canonical URLs.
 export const metadata: Metadata = {
-  metadataBase: new URL("https://hidden-gems-nepal.vercel.app"),
-  title: {
-    default: "HiddenGems Nepal",
-    template: "%s | HiddenGems Nepal",
-  },
-  description:
-    "Discover quiet trails, hilltop viewpoints, mountain lakes, and local food across Nepal. Browse community-submitted places or find a spot on the map.",
+  metadataBase: new URL(origin),
+  title: { default: homeTitle, template: `%s | ${brand}` },
+  description: homeDescription,
+  ...social(homeTitle, homeDescription),
 };
 
 export default async function RootLayout({
```

### `app/page.tsx`

```diff
diff --git a/app/page.tsx b/app/page.tsx
index f63c40b..6774fea 100644
--- a/app/page.tsx
+++ b/app/page.tsx
@@ -1,3 +1,4 @@
+import { homeDescription, homeTitle, social } from '@/lib/seo'
 import { Suspense } from 'react'
 import type { Metadata } from 'next'
 import Link from 'next/link'
@@ -23,33 +24,10 @@ import { DistrictPanorama } from '@/components/home/DistrictPanorama'
 import { getHeroSlides } from '@/lib/queries/hero-slides'
 import featuredStyles from '@/components/places/featured-gems.module.css'
 
-const siteName = 'HiddenGems Nepal'
-const description = 'Explore quiet trails, hilltop viewpoints, and local food across Nepal. Find places on the map and share your own discoveries.'
-const previewImage = {
-  url: '/hero/hidden-gems-nepal-preview.jpg',
-  width: 1200,
-  height: 630,
-  type: 'image/jpeg',
-  alt: 'HiddenGems Nepal over a photo of the turquoise Gokyo Lakes and Himalayan peaks in Solukhumbu.',
-}
-
+// Keep the homepage canonical local to this page. Rendering is unchanged.
 export const metadata: Metadata = {
-  description,
-  alternates: { canonical: '/' },
-  openGraph: {
-    type: 'website',
-    url: '/',
-    siteName,
-    title: siteName,
-    description,
-    images: [previewImage],
-  },
-  twitter: {
-    card: 'summary_large_image',
-    title: siteName,
-    description,
-    images: [previewImage],
-  },
+  description: homeDescription,
+  ...social(homeTitle, homeDescription, '/'),
 }
 
 const DISTRICTS = [
```

### `app/robots.ts`

```ts
// Crawl hints only. The proxy still enforces access, and media remains reachable for previews.
import type { MetadataRoute } from 'next'
import { origin } from '@/lib/seo'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/moderation', '/auth/', '/profile', '/submit'] },
    sitemap: origin + '/sitemap.xml',
  }
}
```

### `app/sitemap.ts`

```ts
// Anonymous, read-only sitemap. Never inherit visitor privileges or expose shared pending previews.
import type { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'
import { getSupabasePublicConfig } from '@/lib/supabase/public-config'
import { origin, placePath } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { url, key } = getSupabasePublicConfig()
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })
  const entries: MetadataRoute.Sitemap = ['/', '/explore', '/faq'].map(path => ({ url: origin + path }))
  let after: string | undefined
  for (;;) {
    const query = db.from('places').select('id,slug,updated_at')
      .eq('status', 'APPROVED').is('deleted_at', null).order('id').limit(500)
    if (after) query.gt('id', after)
    const { data, error } = await query
    if (error) throw new Error('Unable to read approved sitemap entries')
    if (!data.length) return entries
    for (const row of data) {
      if (!row.slug || row.slug === '.' || row.slug === '..') continue
      entries.push({ url: origin + placePath(row.slug), lastModified: row.updated_at || undefined })
    }
    after = data[data.length - 1].id
  }
}
```

### `lib/seo.ts`

```ts
// Shared search and sharing metadata only. No changes to place queries or access checks.
import type { Metadata } from 'next'
import type { Place } from '@/lib/types/places'

export const origin = new URL(process.env.SITE_URL || 'https://hidden-gems-nepal.vercel.app').origin
export const brand = 'HiddenGems Nepal'
export const homeTitle = 'HiddenGems Nepal | Offbeat Travel, Trails & Local Food'
export const homeDescription = 'Find hidden gems in Nepal across 77 districts. Discover underrated places, quiet trails and local food spots recommended by people who know the area.'
const fallback = { url: '/hero/hidden-gems-nepal-preview.jpg', width: 1200, height: 630,
  alt: 'Gokyo Lakes and Himalayan peaks in Solukhumbu, Nepal' }

export function social(title: string, description: string, path?: string, image: { url: string; alt: string } = fallback): Metadata {
  return {
    ...(path && { alternates: { canonical: path } }),
    openGraph: { type: 'website', siteName: brand, title, description, images: [image], ...(path && { url: path }) },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}

export function pageMetadata(title: string, description: string, path?: string): Metadata {
  return { title, description, ...social(title + ' | ' + brand, description, path) }
}

export function placePath(slug: string) {
  return '/places/' + encodeURIComponent(slug)
}

function describe(place: Place) {
  const district = place.districts?.name
  const category = place.categories?.name
  const title = [place.name, district, category].filter(Boolean).join(' · ')
  const detail = place.description?.trim() || place.why_special?.trim() || 'Explore directions and local tips on HiddenGems Nepal.'
  const text = (title + ' — ' + detail).replace(/\s+/g, ' ')
  const chars = Array.from(text)
  const description = chars.length > 160 ? chars.slice(0, 159).join('').replace(/\s+\S*$/, '') + '…' : text
  const cover = place.place_images[0]?.image_url
  const image = cover && (/^\/api\/media\//.test(cover) || (/^https:\/\//i.test(cover) && URL.canParse(cover)))
    ? { url: cover, alt: place.name } : fallback
  return { title, description, image }
}

export function approvedMetadata(place: Place): Metadata {
  const { title, description, image } = describe(place)
  return { title, description, ...social(title + ' | ' + brand, description, placePath(place.slug), image) }
}

export function placeJsonLd(place: Place) {
  const { description, image } = describe(place)
  const { latitude, longitude, average_rating, review_count } = place
  const url = origin + placePath(place.slug)
  return JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Place', '@id': url + '#place',
    url, name: place.name, description,
    image: image === fallback ? undefined : new URL(image.url, origin).href,
    address: { '@type': 'PostalAddress', addressCountry: 'NP', addressRegion: place.districts?.name },
    geo: latitude != null && longitude != null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
      ? { '@type': 'GeoCoordinates', latitude, longitude } : undefined,
    aggregateRating: average_rating >= 1 && average_rating <= 5 && Number.isInteger(review_count) && review_count > 0
      ? { '@type': 'AggregateRating', ratingValue: Number(average_rating.toFixed(1)), ratingCount: review_count,
          bestRating: 5, worstRating: 1 } : undefined,
  }).replace(/</g, '\\u003c')
}
```

### `vercel.json`

These headers mirror existing protections and preserve private media redirects. Cache public hero files for one hour. Vercel cannot set headers on the separate Supabase origin. No application logic changes.

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "nextjs",
  "headers": [
    {
      "source": "/:path*",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" }
      ]
    },
    {
      "source": "/hero/:path*",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=3600, must-revalidate" }]
    },
    {
      "source": "/api/media/:path*",
      "headers": [{ "key": "Cache-Control", "value": "private, no-store" }]
    }
  ]
}
```

## Verification

Production build on Next.js 16.5.3 with placeholder keys, changed-file ESLint, diff checks and clean patch applicability passed. Local HTTP tests used a mock Supabase endpoint capped at 300 records per response. Verified 606 unique URLs, the approved and deleted filters, public key, robots response, title, canonical, fallback photo, Twitter card, parsed coordinates and rating, safe script escaping and pending noindex without JSON-LD. Real RLS, production data, Vercel headers, live auth, social scrapers and Core Web Vitals still need deployment checks.

## Vercel Launch Checklist

1. Import the patched branch using the Next.js preset, repository root, lockfile and default build command. Use separate Supabase projects for preview and production. Protect previews from indexing.
2. Configure Vercel environment variables before building. Keep private keys server-only.

| Name | Value or purpose |
|---|---|
| SITE_URL | Preferred production HTTPS origin without a path. Defaults to https://hidden-gems-nepal.vercel.app. Rebuild after changing it. |
| NEXT_PUBLIC_SUPABASE_URL | Supabase HTTPS project origin |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Public publishable key. Legacy NEXT_PUBLIC_SUPABASE_ANON_KEY also works. |
| SUPABASE_SECRET_KEY | Server-only key for existing privileged features. Legacy SUPABASE_SERVICE_ROLE_KEY also works. Never expose either in browser variables. |
| MAPBOX_PUBLIC_TOKEN | Public pk. token for maps. NEXT_PUBLIC_MAPBOX_TOKEN is a build-time fallback. Restrict to allowed origins. |
| GA_MEASUREMENT_ID and GA_API_SECRET | Optional analytics pair. Keep the secret server-only. |

3. Leave VERCEL automatic. TRUSTED_CLIENT_IP_HEADER is unnecessary on Vercel. Confirm existing migrations, PostGIS, RLS and storage policies. Compare sitemap entries with the approved, undeleted rows visible to anonymous visitors.
4. Configure Supabase Auth Site URL and allowed /auth/callback redirects including the existing next parameter. Verify Mapbox origins, DNS, HTTPS and redirects from alternate hosts to the canonical host.
5. Run npm ci, npm run build and the project lint command. Deploy a protected preview. Check login, submissions, saved places, map, reviews and moderation. Verify /admin access still requires authorization.
6. Check /robots.txt and /sitemap.xml. Inspect an approved place with a photo, one without a rating, a shared pending place and a deleted record. Verify no pending or removed URL appears in the sitemap. Test a signed-out media request and verify private, no-store on the redirect. Inspect frame and MIME headers.
7. Validate rendered JSON-LD at https://validator.schema.org/ and inspect social previews. Test mobile LCP, INP and CLS on home, Explore and a photo-heavy place page.
8. Promote only after smoke tests pass. Verify ownership in Google Search Console, submit /sitemap.xml, inspect sample URLs and monitor indexed pages, queries by district, clicks and crawl errors. Roll back the deployment if critical checks regress.
