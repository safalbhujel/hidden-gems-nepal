// ─────────────────────────────────────────────────────────────────────────────
// Core domain types for the HiddenGems Nepal place system
// ───────────────────────────
// ──────────────────────────────────────────────────

import type { ExplorerIdentity } from '@/lib/profile-identity'

export interface Category {
  id: string
  name: string
  slug: string
  description: string | null
  icon: string | null
  is_active: boolean
}

export interface Province {
  id: string
  name: string
}

export interface District {
  id: string
  name: string
  slug: string
  province_id: string
  provinces?: Province | null
}

export interface PlaceImage {
  id: string
  place_id: string
  image_url: string
  sort_order: number
  created_at: string
}

export interface Tag {
  id: string
  name: string
  slug: string
}

export interface PlaceTag {
  place_id: string
  tag_id: string
  tags?: Tag
}

export interface Review {
  id: string
  place_id: string
  user_id: string
  rating: number
  comment: string | null
  created_at: string
  source?: 'review' | 'comment'
  profiles?: ExplorerIdentity | null
}

// ─────────────────────────────────────────────────────────────────────────────
// PlaceCardData — lightweight, minimal shape used on grids/lists.
// Only fetches the fields PlaceCard needs (prevents over-fetching).
// ─────────────────────────────────────────────────────────────────────────────
export interface PlaceCardData {
  id: string
  slug: string
  name: string
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'DRAFT' | 'ARCHIVED' | string
  submitted_by: string | null
  publisher?: ExplorerIdentity | null
  hidden_score: number
  average_rating: number
  review_count: number
  description?: string | null
  why_special?: string | null
  category_id?: string | null
  district_id?: string | null
  budget?: string | null
  best_season?: string | null
  travel_tips?: string | null
  latitude?: number | null
  longitude?: number | null
  map_url?: string | null
  categories: {
    id?: string
    name: string
    icon: string | null
    slug?: string
  } | null
  districts: {
    id?: string
    name: string
    slug?: string
  } | null
  // Keep the cover for callers that only render one image.
  cover_image_url: string | null
  image_count?: number
  image_urls?: string[]
  uploaded_video_urls?: string[]
  // Live engagement & interaction fields
  heart_count?: number
  is_hearted?: boolean
  is_saved?: boolean
  my_rating?: number
  comment_count?: number
}

// ─────────────────────────────────────────────────────────────────────────────
// PlaceMapPin — data shape for interactive Mapbox pins
// ─────────────────────────────────────────────────────────────────────────────
export type AroundNepalPlace = Pick<PlaceCardData,
  'id' | 'slug' | 'name' | 'status' | 'description' | 'hidden_score' | 'budget' |
  'categories' | 'districts' | 'cover_image_url' | 'is_saved' | 'latitude' | 'longitude'
>

export interface PlaceMapPin {
  id: string
  slug: string
  name: string
  status?: 'APPROVED' | 'PENDING' | 'REJECTED' | string
  latitude: number
  longitude: number
  hidden_score: number
  average_rating: number
  review_count: number
  cover_image_url: string | null
  category: {
    name: string
    icon: string | null
    slug: string
  } | null
  district: {
    name: string
    slug: string
  } | null
}

// ─────────────────────────────────────────────────────────────────────────────
// Place — full data shape used on the /places/[slug] details page.
// ─────────────────────────────────────────────────────────────────────────────
export interface Place {
  id: string
  name: string
  slug: string
  description: string
  why_special: string
  category_id: string | null
  district_id: string | null
  submitted_by: string | null
  publisher?: ExplorerIdentity | null
  location: string | null
  latitude: number | null
  longitude: number | null
  map_url: string | null
  video_url: string | null
  budget: string | null
  best_time: string | null
  best_season: string | null
  difficulty: string | null
  travel_tips: string | null
  status: 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'ARCHIVED'
  show_pending_details?: boolean
  hidden_score: number
  average_rating: number
  review_count: number
  created_at: string
  updated_at: string
  categories: Category | null
  districts: (District & { provinces?: Province | null }) | null
  place_images: PlaceImage[]
  place_tags: PlaceTag[]
  reviews: Review[]
  heart_count?: number
  is_hearted?: boolean
  is_saved?: boolean
}

// ─────────────────────────────────────────────────────────────────────────────
// Query options for the explore page
// ─────────────────────────────────────────────────────────────────────────────
export type SortOption = 'newest' | 'highest_rated' | 'most_hidden' | 'most_reviewed'

export type VerificationFilter = 'all' | 'verified' | 'pending'

export interface GetPlacesOptions {
  categorySlug?: string
  districtSlug?: string
  search?: string
  sort?: SortOption
  limit?: number
  offset?: number
  userId?: string | null
}
