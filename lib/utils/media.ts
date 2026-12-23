// lib/utils/media.ts
import { isHttpUrl } from './geo';

export type SocialPlatform =
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'facebook'
  | 'twitter'
  | 'video'
  | 'web';

export interface MediaSource {
  id?: string;
  url: string;
  platform: SocialPlatform;
  title?: string;
  author?: string;
}

export interface UploadedImageItem {
  id: string;
  file?: File;
  previewUrl: string;
  sourceType: 'upload' | 'url';
}

export function getProfilePlacePhotos(images: Array<{ image_url: string; sort_order: number | null }> = []) {
  return [...new Set([...images]
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map(({ image_url }) => image_url?.trim())
    .filter((url) => url && (isHttpUrl(url) || /^\/(?![/\\])/.test(url))))];
}

export function canOptimizePlaceImage(src: string) {
  if (src.startsWith('/')) return /^\/(hero|avatars|icons|_next\/static\/media)\/[^?#]+$/.test(src);

  try {
    const url = new URL(src);
    return url.protocol === 'https:' && !url.port && (
      url.hostname === 'images.unsplash.com' ||
      (url.hostname === 'lh3.googleusercontent.com' && url.pathname.startsWith('/grass-cs/') && !url.search) ||
      (url.origin === process.env.NEXT_PUBLIC_SUPABASE_URL && url.pathname.startsWith('/storage/v1/object/public/') && !url.search)
    );
  } catch {
    return false;
  }
}

export function detectPlatform(url: string): SocialPlatform {
  if (!isHttpUrl(url)) return 'web';
  const { hostname, pathname } = new URL(url);
  const matches = (...domains: string[]) => domains.some((domain) => hostname === domain || hostname.endsWith('.' + domain));
  if (matches('instagram.com', 'instagr.am')) return 'instagram';
  if (matches('tiktok.com')) return 'tiktok';
  if (matches('youtube.com', 'youtu.be', 'youtube-nocookie.com')) return 'youtube';
  if (matches('facebook.com', 'fb.watch', 'fb.com')) return 'facebook';
  if (matches('twitter.com', 'x.com')) return 'twitter';
  if (/\.(mp4|webm|mov|m4v)$/i.test(pathname)) return 'video';
  return 'web';
}

export function getPlatformLabel(platform: SocialPlatform): string {
  switch (platform) {
    case 'instagram':
      return 'Instagram Reel / Post';
    case 'tiktok':
      return 'TikTok Video';
    case 'youtube':
      return 'YouTube Video / Short';
    case 'facebook':
      return 'Facebook Video';
    case 'twitter':
      return 'X (Twitter) Post';
    case 'video':
      return 'Raw Video Footage';
    default:
      return 'Web & Social Article';
  }
}

export function getPlatformActionText(platform: SocialPlatform): string {
  switch (platform) {
    case 'instagram':
      return 'View Reel on Instagram';
    case 'tiktok':
      return 'Watch on TikTok';
    case 'youtube':
      return 'Watch on YouTube';
    case 'facebook':
      return 'Watch on Facebook';
    case 'twitter':
      return 'View on X';
    case 'video':
      return 'Watch Full Video';
    default:
      return 'Visit Creator Source';
  }
}

export function getYouTubeEmbedUrl(url: string): string | null {
  if (detectPlatform(url) !== 'youtube') return null;
  const parsed = new URL(url);
  const parts = parsed.pathname.split('/');
  const id = parsed.hostname === 'youtu.be' || parsed.hostname.endsWith('.youtu.be') ? parts[1] :
    ['embed', 'v', 'shorts'].includes(parts[1]) ? parts[2] : parsed.searchParams.get('v');
  return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

export function parseMediaSources(videoUrl: string | null | undefined): MediaSource[] {
  if (!videoUrl) return [];
  const trimmed = videoUrl.trim();
  if (!trimmed) return [];

  let entries: unknown[] = [{ url: trimmed, title: 'Original Video / Social Post' }];
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      entries = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return [];
    }
  }
  return entries.flatMap((entry) => {
    if (!entry || typeof entry !== 'object' || !('url' in entry) || typeof entry.url !== 'string') return [];
    const url = entry.url.trim();
    const signedMedia = /^\/api\/media\/[\w-]+\/place-videos\/[\w./-]+$/.test(url);
    if (!signedMedia && !isHttpUrl(url)) return [];
    const title = 'title' in entry && typeof entry.title === 'string' ? entry.title.trim().slice(0, 150) : undefined;
    const author = 'author' in entry && typeof entry.author === 'string' ? entry.author.trim().slice(0, 150) : undefined;
    return [{ url, platform: signedMedia ? 'video' : detectPlatform(url), title, author } satisfies MediaSource];
  });
}
