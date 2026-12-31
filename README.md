<div align="center">

<a href="https://hiddengemsnepal.vercel.app/explore?view=map#explore-results">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="./docs/media/readme-cover-still.webp">
    <img src="./docs/media/readme-cover.gif" alt="Open the HiddenGems Nepal map. Discover the Nepal most people miss.">
  </picture>
</a>

# HiddenGems Nepal

Find quiet waterfalls, small tea shops, and hilltop viewpoints shared by locals across all 77 districts of Nepal.

**[Explore places ↗](https://hiddengemsnepal.vercel.app/explore)** · **[Open the map ↗](https://hiddengemsnepal.vercel.app/explore?view=map#explore-results)** · **[Share a place ↗](https://hiddengemsnepal.vercel.app/submit)**

[Why try it?](#why-try-it) · [Run locally](#getting-started-for-developers) · [Report an issue](https://github.com/safalbhujel/hidden-gems-nepal/issues)

</div>

## What is HiddenGems Nepal?

A community travel guide for the places people usually hear about by word of mouth. Browse for a peaceful walk, a café worth the detour, or a sunset view for the weekend. Place pages bring together photos, a location, and details from people who know the place.

# Why try it?

- ## Find a place that fits your day.
- Browse by district or category, look for something near you, and check the photos and directions before setting out.
- ## Help a local place get discovered.
-  Share a family-run tea shop, a community homestay, or a viewpoint in your village. A clear photo and useful directions can put it on the map for people who’d never hear about it otherwise.
- ## Pass along what you learned.
-  A note about the best time to go, typical costs, or where a trail begins makes the next person’s visit easier.

<details>
<summary><strong>Plan your first outing</strong></summary>

1. Open [Explore](https://hiddengemsnepal.vercel.app/explore) and choose a district or category.
2. Switch to the [map](https://hiddengemsnepal.vercel.app/explore?view=map#explore-results) to see where places are. Choose **Near Me** to start around your current location.
3. Open a place for photos, visit tips, and directions. Sign in to save verified places to your list.

</details>

<details>
<summary><strong>Put a local place on the map</strong></summary>

1. Sign in and open [Share a Place](https://hiddengemsnepal.vercel.app/submit).
2. Add a name, district, and category. Pin the location if you know it, and add photos that show what visitors can expect.
3. Tell people what makes it worth visiting. Include details like the best season, access, or typical costs when you know them.
4. Submit it for verification. Track the submission from your profile.

</details>

## What you can do

| Feature | How it helps |
| :--- | :--- |
| **Search and filters** | Search for the kind of place you want and narrow your results by category or district. |
| **Interactive map** | Browse places by location, find gems near you, and open directions in Google Maps. |
| **Photos, videos, and visit tips** | See what a place looks like and check details like the best time to go and what to budget. |
| **Hidden Score** | Get a sense of how under the radar a place is and sort Explore by **Most Hidden**. |
| **Saved places and ratings** | Sign in to save verified places for later and add ratings after you visit. |
| **Community submissions** | Share places with photos and practical details. Check **Pending verification** in Explore to see submissions awaiting review. |

More answers are available in the [app FAQ](https://hiddengemsnepal.vercel.app/faq).

## Technology

[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-0891B2?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PostGIS](https://img.shields.io/badge/PostGIS-Geospatial-316192?style=for-the-badge&logo=postgresql&logoColor=white)](https://postgis.net/)

| Component | Purpose |
| :--- | :--- |
| **Next.js App Router and TypeScript** | Page rendering, routing, and typed application code. |
| **Tailwind CSS and shadcn/ui** | Responsive layouts and shared interface components. |
| **Supabase and PostGIS** | PostgreSQL, authentication, media storage, and location data. |
| **Mapbox GL JS and Leaflet** | Interactive mapping with a 2D fallback. |
| **Vercel** | Hosting for the public app. |

## Getting Started (For Developers)

Use Node.js 20.9 or later and npm.

```bash
git clone https://github.com/safalbhujel/hidden-gems-nepal.git
cd hidden-gems-nepal
npm ci
```

Use a development Supabase project with PostGIS and the [app schema](./supabase/migrations). Set the public project URL and publishable key in `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. See the [map hosting guide](./docs/maps.md) for local map setup.

```bash
npm run dev
```

Open [localhost:3000](http://localhost:3000). Use `npm run lint` to check the code, or `npm run build` followed by `npm run start` to preview a production build.

For local Google sign-in, allow `http://localhost:3000/auth/callback` on your development Supabase project. Production uses only `https://hiddengemsnepal.vercel.app/auth/callback`. Run `npm run test:security` with Node 22.18 or newer to test account switching, session verification, access controls, and redirects with synthetic data.

---

Cover photography cropped and animated from the app’s existing photos. [Gokyo Lakes by Vyacheslav Argenberg](https://commons.wikimedia.org/wiki/File:Gokyo_Ri_summit,_Gokyo_Lake,_Nepal,_Himalayas.jpg) · [Dhakmar by Nir gurung](https://commons.wikimedia.org/wiki/File:Dhakmar_village_mustang.jpg) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
