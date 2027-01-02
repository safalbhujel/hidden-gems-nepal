export const PHOTO_LICENSES = {
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
} as const

export interface HeroFrame {
  src: string
  enhancedSrc?: string
  name: string
  district?: string
  slug?: string
  pending?: boolean
  credit?: {
    author: string
    source: string
    license: keyof typeof PHOTO_LICENSES
  }
}

export interface HeroSlide extends HeroFrame {
  slug: string
}

export const DHAKMAR_PHOTO = {
  src: '/hero/dhakmar.webp',
  name: 'Dhakmar',
  district: 'Mustang',
  credit: {
    author: 'Nir gurung',
    source: 'https://commons.wikimedia.org/wiki/File:Dhakmar_village_mustang.jpg',
    license: 'CC BY 4.0',
  },
} satisfies HeroFrame

export const HERO_DEMO_PHOTOS: readonly [HeroFrame, ...HeroFrame[]] = [
  {
    src: '/hero/gokyo-lakes.webp',
    name: 'Gokyo Lakes',
    district: 'Solukhumbu',
    credit: {
      author: 'Vyacheslav Argenberg',
      source: 'https://commons.wikimedia.org/wiki/File:Gokyo_Ri_summit,_Gokyo_Lake,_Nepal,_Himalayas.jpg',
      license: 'CC BY 4.0',
    },
  },
  {
    src: '/hero/kanyam-tea-gardens.webp',
    name: 'Kanyam Tea Gardens',
    district: 'Ilam',
    credit: {
      author: 'Hari gurung77',
      source: 'https://commons.wikimedia.org/wiki/File:Tea_garden_views.jpg',
      license: 'CC BY-SA 4.0',
    },
  },
  DHAKMAR_PHOTO,
  {
    src: '/hero/patan-durbar-square.webp',
    name: 'Patan Durbar Square',
    district: 'Lalitpur',
    credit: {
      author: 'Jeena Maharjan',
      source: 'https://commons.wikimedia.org/wiki/File:Patan_Durbar_Square_at_dusk_-_2026.jpg',
      license: 'CC BY-SA 4.0',
    },
  },
]

// The catalog arrives newest first. Keep the newest place at the end of the book.
export function albumPages(slides: readonly HeroSlide[]): HeroFrame[] {
  const photos = new Map<string, HeroFrame>(HERO_DEMO_PHOTOS.map(frame => [frame.src, frame]))
  for (const slide of [...slides].reverse()) photos.set(slide.src, slide)
  return [...photos.values()]
}

// A null page is the front cover, reached from either end of the spread.
export function turnPage(index: number | null, count: number, direction: -1 | 1) {
  const next = index === null ? (direction === 1 ? 0 : count - 1) : index + direction
  return next < 0 || next >= count ? null : next
}

export function getEnhancedHeroPhoto(src: string): string | undefined {
  if (!URL.canParse(src)) return

  const photo = new URL(src)
  if (
    photo.origin === 'https://lh3.googleusercontent.com' &&
    !photo.username && !photo.password && !photo.search && !photo.hash &&
    /^\/grass-cs\/[\w-]+(?:=[\w-]+)?$/.test(photo.pathname)
  ) {
    photo.pathname = photo.pathname.replace(/=[\w-]+$/, '') + '=s2560'
    return photo.href
  }
}
