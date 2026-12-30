import { isHttpUrl } from './geo';

export const socialFrameOrigins = {
  youtube: 'https://www.youtube-nocookie.com',
  instagram: 'https://www.instagram.com',
  tiktok: 'https://www.tiktok.com',
  facebook: 'https://www.facebook.com',
  twitter: 'https://platform.twitter.com',
  vimeo: 'https://player.vimeo.com',
} as const;

type Provider = keyof typeof socialFrameOrigins;
type ShortLinkProvider = 'instagram' | 'tiktok' | 'facebook';
type PlayerLayout = 'landscape' | 'portrait' | 'post';

export interface SocialEmbed {
  provider: Provider;
  src: string;
  layout: PlayerLayout;
}

const hosts: Record<Provider, readonly string[]> = {
  youtube: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com'],
  instagram: ['instagram.com', 'www.instagram.com', 'm.instagram.com', 'instagr.am', 'www.instagr.am'],
  tiktok: ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
  facebook: ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com', 'fb.watch'],
  twitter: ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com', 'mobile.x.com'],
  vimeo: ['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'],
};

function getProvider(url: URL): Provider | undefined {
  if (url.port) return undefined;
  return (Object.keys(hosts) as Provider[]).find((provider) => hosts[provider].includes(url.hostname));
}

function player(provider: Provider, path: string, layout: PlayerLayout, params?: Record<string, string>): SocialEmbed {
  const url = new URL(path, socialFrameOrigins[provider]);
  if (params) url.search = new URLSearchParams(params).toString();
  return { provider, src: url.href, layout };
}

function youtubeStart(time: string | null) {
  if (!time) return 0;
  if (/^\d{1,6}$/.test(time)) return Number(time);
  const match = /^(?:(\d{1,3})h)?(?:(\d{1,3})m)?(?:(\d{1,5})s)?$/.exec(time);
  return match ? Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0) : 0;
}

export function getSocialEmbed(raw: string): SocialEmbed | null {
  if (!isHttpUrl(raw)) return null;
  const url = new URL(raw);
  const provider = getProvider(url);
  const [first, second, third] = url.pathname.split('/').filter(Boolean);

  switch (provider) {
    case 'youtube': {
      const id = url.hostname === 'youtu.be' ? first : first === 'watch' ? url.searchParams.get('v') :
        ['embed', 'v', 'shorts', 'live'].includes(first) ? second : null;
      if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
      const start = youtubeStart(url.searchParams.get('start') ?? url.searchParams.get('t'));
      return player(provider, `/embed/${id}`, first === 'shorts' ? 'portrait' : 'landscape', {
        autoplay: '1', playsinline: '1', ...(start > 0 ? { start: String(start) } : {}),
      });
    }
    case 'instagram': {
      const formats = ['p', 'reel', 'reels', 'tv'];
      const kind = formats.includes(first) ? first : second;
      const id = formats.includes(first) ? second : third;
      if (first === 'share' || !formats.includes(kind) || !id || !/^[A-Za-z0-9_-]{1,32}$/.test(id)) return null;
      return player(provider, `/${kind === 'reels' ? 'reel' : kind}/${id}/embed/`, 'portrait');
    }
    case 'tiktok': {
      const id = ((first?.startsWith('@') && (second === 'video' || second === 'photo')) || (first === 'player' && second === 'v1')) ? third : undefined;
      return id && /^\d{15,22}$/.test(id) ? player(provider, `/player/v1/${id}`, 'portrait', { autoplay: '1', rel: '0' }) : null;
    }
    case 'facebook': {
      // Facebook permalinks may include a descriptive slug before the video ID.
      const video = url.pathname.match(/^\/(?:([a-zA-Z0-9._-]+)\/)?videos\/(?:[^/]+\/)?(\d{1,25})\/?$/);
      const reel = url.pathname.match(/^\/reels?\/(\d{1,25})\/?$/);
      const watchId = first === 'watch' || first === 'video.php' ? url.searchParams.get('v') : null;
      const id = video?.[2] ?? reel?.[1] ?? watchId;
      if (!id || !/^\d{1,25}$/.test(id)) return null;
      let href = `https://www.facebook.com/watch/?v=${id}`;
      if (video?.[1]) href = `https://www.facebook.com/${video[1]}/videos/${id}/`;
      if (reel) href = `https://www.facebook.com/reel/${id}/`;
      return player(provider, '/plugins/video.php', reel ? 'portrait' : 'landscape', { href, show_text: 'false', autoplay: 'true' });
    }
    case 'twitter': {
      const id = /^\/(?:[^/]+|i\/web)\/status\/(\d{1,22})(?:\/|$)/.exec(url.pathname)?.[1];
      return id ? player(provider, '/embed/Tweet.html', 'post', { id, dnt: 'true' }) : null;
    }
    case 'vimeo': {
      const id = first === 'video' ? second : first;
      if (!id || !/^\d{1,14}$/.test(id)) return null;
      const hash = url.searchParams.get('h') ?? (first === 'video' ? null : second);
      return player(provider, `/video/${id}`, 'landscape', {
        ...(hash && /^[a-zA-Z0-9]{6,32}$/.test(hash) ? { h: hash } : {}), autoplay: '1', dnt: '1',
      });
    }
    default:
      return null;
  }
}

export function getShortSocialLink(raw: string): { provider: ShortLinkProvider; url: URL } | null {
  if (!isHttpUrl(raw)) return null;
  const url = new URL(raw);
  const provider = getProvider(url);
  if (provider !== 'tiktok' && provider !== 'instagram' && provider !== 'facebook') return null;

  const shortHost = ['vm.tiktok.com', 'vt.tiktok.com', 'fb.watch'].includes(url.hostname);
  const pattern = shortHost ? /^\/[A-Za-z0-9_-]{2,80}\/?$/ :
    provider === 'tiktok' ? /^\/t\/[A-Za-z0-9_-]{2,80}\/?$/ :
    provider === 'instagram' ? /^\/share\/(?:(?:reel|p)\/)?[A-Za-z0-9_-]{2,80}\/?$/ :
    /^\/share\/(?:r|v)\/[A-Za-z0-9_-]{2,80}\/?$/;
  if (!pattern.test(url.pathname)) return null;

  url.protocol = 'https:';
  url.search = '';
  url.hash = '';
  return { provider, url };
}
