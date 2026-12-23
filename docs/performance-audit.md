# HiddenGems Nepal performance audit

## Database round trips

Counts cover the indicated data fetches. The local HTTP fixture ran the original and updated applications against the same Supabase responses. Session verification, request rate limits, unrelated queries, and Storage downloads are outside the counts. A warm request follows a successful cache fill.

| Data fetch | Before | After | Evidence |
| --- | ---: | ---: | --- |
| Homepage discovery, guest | 3 | 1 | Local HTTP trace and one live PostgREST request for the new feed |
| Homepage discovery and bookmark state, signed in | 4 | 1 | Local HTTP trace |
| Homepage featured photos, cold / warm | 1 / 1 | 1 / 0 | Local HTTP trace |
| Home categories and districts, cold / warm | 2 / 0 | 2 / 0 | Local HTTP trace |
| Homepage comment moderation totals | 1 | 1 | Local HTTP trace |
| Destination detail and metadata, guest | 2 | 1 | Local HTTP trace |
| Destination detail, metadata and bookmark state, signed in | 3 | 1 | Local HTTP trace |
| Destination comment moderation | 2 | 1 | Local HTTP trace |
| Explore verified cards and bookmark state, signed in | 2 | 1 | Query structure |
| Destination contributor contact lookup with 205 contributors | 3 | 1 | Original batches of 100 IDs and a PostgreSQL test of the new lookup |
| Featured photos API data, warm | 1 | 0 | Original endpoint called the loader on each request. A local HTTP trace confirmed a cache hit after loading the home page. |
| Staff place editor dropdowns, cold / warm | 3 / 3 | 3 / 0 | Query structure and a local category cache trace |
| Staff district editor province dropdown, cold / warm | 1 / 1 | 1 / 0 | Query structure and cache policy |
| Profile rating count | 1 | 1 | Exact count via HEAD with zero response rows |
| Bookmark save / remove | 3 / 2 | 1 / 1 | Query structure and SQL tests for repeated saves and removal after unpublishing |

The destination feeds already embedded images and other relationships through PostgREST. Explore requests either grid cards or map pins based on the selected view. Search suggestions, map pins, profile collections, and staff lists already use set-based reads. Cold reference fills, authentication, moderation, and Storage operations still have independent requests. Each protected image or video URL checks the current publication status and verifies attachment ownership before issuing its short-lived signed URL.

## Indexes and migrations

Both migrations were applied on the linked Supabase database. The catalog showed all eight added indexes as valid and confirmed the retained admin rate-limit index. The new home feed view uses the caller's row-level policies. Live PostgREST returned both published destinations and their filtered relationship payloads in one request.

| Index | Use |
| --- | --- |
| `places_approved_recent_idx` | Approved destinations ordered by creation time |
| `places_approved_rating_idx` | Approved destinations ordered by rating |
| `places_approved_hidden_idx` | Approved destinations ordered by hidden score |
| `places_approved_search_idx` | Trigram search on approved names and descriptions |
| `places_submitter_recent_idx` | Owner submissions, newest first, and reverse owner FK lookup |
| `reviews_author_idx` | Profile rating count and reverse reviewer FK lookup |
| `saved_places_destination_idx` | Reverse bookmark FK lookup |
| `place_tags_tag_idx` | Reverse tag FK lookup |

The migration removes `admin_attempts_window_start_idx` because `admin_attempts_window` covers the same column. Existing primary and unique keys and existing catalog and spatial indexes cover slug, user bookmark, image, category, district, and coordinate lookups. The busiest sorts use small partial indexes for approved records. Review counts and other frequently updated columns were deferred where there was no measured indexing benefit.

A 12,000-destination PostgreSQL fixture selected the three rank indexes and the trigram index for the corresponding queries. Production contains two destinations, so no production latency improvement is estimated. [Supabase query optimization](https://supabase.com/docs/guides/database/query-optimization)

## Caching and media

- Public categories and districts and authorized staff picker data use a one-hour fallback expiry. Category, district, province, and tag mutations invalidate their affected tags. Featured photos share a five-minute cache between the home page and its refresh API. Staff destination and photo updates and owner edits invalidate the featured-photo cache. Navigation labels and design options are bundled with the application. [Next.js data caching](https://nextjs.org/docs/app/api-reference/functions/unstable_cache)
- The lead hero and main destination photo keep eager loading and high fetch priority. Carousel slides mount when visited, and thumbnails, card images below the fold, avatars, and trip images use lazy loading with asynchronous decoding. Fixed image sizes and aspect ratios reserve space. Video embeds defer offscreen loading and direct video preloading. The Next image optimizer and existing upload pipeline provide WebP where applicable. [Next.js image component](https://nextjs.org/docs/app/api-reference/components/image)
- The four bundled WebP originals dropped from **6,450,576 bytes to 1,535,828 bytes** across the entire set, a **76.2% reduction**. Actual browser transfer sizes depend on requested width and device.

| Hero photo | Before | After |
| --- | ---: | ---: |
| Dhakmar | 1,035,352 B | 234,496 B |
| Gokyo Lakes | 2,091,886 B | 458,796 B |
| Kanyam tea gardens | 2,324,696 B | 588,946 B |
| Patan Durbar Square | 998,642 B | 253,590 B |

## Optimistic actions

Ratings, comments, and deletions update the feed and visible counts immediately. A rejected request restores the previous entries and counts, keeps comment drafts, and shows an error toast. The UI uses server-confirmed rating totals after a successful mutation. Bookmarks submit the desired state so retrying the same operation cannot flip it back. Existing heart and bookmark buttons retain immediate visual feedback and prevent a second click during an in-flight operation. Place submissions continue to show their real review status after the server accepts the submission.

## Verification

- The production build, TypeScript, ESLint, and `git diff --check` passed.
- Chromium verified that a three-photo carousel mounted one image initially at a 390 px viewport and mounted the second on navigation.
- With a delayed mock backend, Chromium verified instant rating, comment, deletion, and bookmark updates, then verified rollback, error toasts, and successful retries. The failed comment submission preserved its draft.
- A staff category change in the local fixture expired both warm category caches. The public home page and staff place picker each fetched the new category once and reused the cache on their next requests.

## Files changed

| File | Change |
| --- | --- |
| `app/(auth)/choose-username/page.tsx` | Lazy load theme-dependent marks |
| `app/(auth)/forgot-password/page.tsx` | Lazy load theme-dependent marks |
| `app/(public)/places/[slug]/page.tsx` | Share detail data between metadata and page and embed saved state |
| `app/admin/(console)/[section]/page.tsx` | Reuse cached staff dropdown data |
| `app/admin/(console)/page.tsx` | Decode the hero asynchronously |
| `app/api/places/featured-photos/route.ts` | Reuse the shared hero data cache |
| `app/page.tsx` | Batch discovery sections and defer trip photos |
| `app/places/actions.ts` | Use desired-state bookmark writes and invalidate hero data on owner edits |
| `app/profile/page.tsx` | Count ratings without fetching review IDs |
| `components/auth/UnifiedAuthFlow.tsx` | Lazy load theme-dependent marks |
| `components/home/HeroSlideshow.tsx` | Decode hero imagery asynchronously |
| `components/layout/logo.tsx` | Defer theme-dependent marks |
| `components/layout/navbar.tsx` | Use the logo's default loading policy |
| `components/maps/ExploreMap.tsx` | Lazy load marker previews |
| `components/places/PlaceActionButtons.tsx` | Send desired bookmark state and guard in-flight clicks |
| `components/places/PlaceCardPhotos.tsx` | Mount secondary photos when visited |
| `components/places/PlaceGallery.tsx` | Defer thumbnails and decode asynchronously |
| `components/places/PlaceReviewsSection.tsx` | Optimistic feedback, counts, and rollback |
| `components/places/PlaceSocialMediaSources.tsx` | Defer media embeds and video loading |
| `components/places/SubmitGemForm.tsx` | Defer upload preview images |
| `components/profile/AvatarCropModal.tsx` | Decode the crop source asynchronously |
| `components/profile/ProfilePlacePhoto.tsx` | Defer profile place imagery |
| `components/ui/user-avatar.tsx` | Use native lazy loading and keep the fixed-size fallback |
| `docs/performance-audit.md` | Record findings, verification, and file inventory |
| `lib/operations/actions.ts` | Invalidate affected reference and featured-photo cache tags |
| `lib/operations/reference-options.ts` | Cache staff reference data |
| `lib/queries/hero-slides.ts` | Cache featured photos across requests |
| `lib/queries/places.ts` | Batch discovery and contacts, embed saved state, memoize detail data |
| `lib/types/places.ts` | Include saved state in destination details |
| `public/hero/dhakmar.webp` | Resize and recompress |
| `public/hero/gokyo-lakes.webp` | Resize and recompress |
| `public/hero/kanyam-tea-gardens.webp` | Resize and recompress |
| `public/hero/patan-durbar-square.webp` | Resize and recompress |
| `supabase/migrations/20261223115906_streamline_place_reads.sql` | Add indexes, batched contacts, and idempotent bookmark writes |
| `supabase/migrations/20261223120749_expose_home_feed_as_view.sql` | Publish the filtered feed through a row-policy-aware view |
