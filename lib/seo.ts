// Shared search and sharing metadata only. No changes to place queries or access checks.
import type { Metadata } from 'next'
import type { Place } from '@/lib/types/places'

const defaultOrigin = 'https://hiddengemsnepal.vercel.app'
const siteUrl = process.env.SITE_URL?.trim()
const configuredSite = siteUrl && URL.canParse(siteUrl) ? new URL(siteUrl) : null
export const origin = configuredSite?.protocol === 'https:' && !configuredSite.username && !configuredSite.password
  ? configuredSite.origin
  : defaultOrigin
export const brand = 'HiddenGems Nepal'
export const homeTitle = brand + ' | Discover the Nepal That Everyone Misses'
export const homeDescription = 'Find hidden gems in Nepal, from quiet waterfalls to local tea shops and hilltop viewpoints. Explore the map for photos, directions and tips from locals.'
export const websiteJsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: brand,
  alternateName: 'Hidden Gems Nepal',
  url: origin + '/',
}).replace(/</g, '\\u003c')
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
