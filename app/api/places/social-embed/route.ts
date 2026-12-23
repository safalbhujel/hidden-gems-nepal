import { limitPublicRequest } from '@/lib/security/rate-limit';
import { getShortSocialLink, getSocialEmbed } from '@/lib/utils/social-embed';

const redirects = new Set([301, 302, 303, 307, 308]);
const unavailable = () => Response.json({ embed: null }, { status: 404, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request: Request) {
  const input = new URL(request.url).searchParams.get('url');
  const source = input && getShortSocialLink(input);
  if (!source) return unavailable();

  const limited = await limitPublicRequest('media', request);
  if (limited) return limited;

  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(5000)]);
  let url = source.url;
  try {
    for (let hop = 0; hop < 4; hop++) {
      const response = await fetch(url, { redirect: 'manual', cache: 'no-store', signal });
      const location = response.headers.get('location');
      void response.body?.cancel().catch(() => {});
      if (!redirects.has(response.status) || !location) return unavailable();

      const target = new URL(location, url).href;
      const embed = getSocialEmbed(target);
      if (embed?.provider === source.provider) {
        return Response.json({ embed }, { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=3600' } });
      }

      const next = getShortSocialLink(target);
      if (!next || next.provider !== source.provider || next.url.href === url.href) return unavailable();
      url = next.url;
    }
  } catch {
    // A blocked, expired, or slow share link can still be opened on its original platform.
  }
  return unavailable();
}
