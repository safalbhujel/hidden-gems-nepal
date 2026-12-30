'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpRight, Film, LoaderCircle, Play } from 'lucide-react';
import { SocialPlatformIcon } from '@/components/ui/social-platform-icon';
import { PlaceVideo } from '@/components/places/PlaceVideo';
import { buttonVariants } from '@/components/ui/button';
import { getPlatformActionText, getPlatformLabel, type MediaSource } from '@/lib/utils/media';
import { getShortSocialLink, getSocialEmbed, socialFrameOrigins, type SocialEmbed } from '@/lib/utils/social-embed';
import { cn } from '@/lib/utils';

function SocialPlayer({ source, title }: { source: MediaSource; title: string }) {
  const direct = getSocialEmbed(source.url);
  const short = getShortSocialLink(source.url);
  const [embed, setEmbed] = useState<SocialEmbed | null>(null);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const request = useRef<AbortController | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (embed?.provider !== 'tiktok') return;

    function onMessage(event: MessageEvent) {
      if (event.origin !== socialFrameOrigins.tiktok || event.source !== frame.current?.contentWindow) return;
      if (event.data?.['x-tiktok-player'] !== true || event.data.type !== 'onPlayerError') return;
      if (event.data.value?.errorCode === 3002) return;
      setEmbed(null);
      setLoading(false);
      setUnavailable(true);
    }

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [embed?.provider]);

  async function openPlayer() {
    if (loading || request.current) return;
    setUnavailable(false);
    setLoading(true);
    if (direct) {
      setEmbed(direct);
      return;
    }
    if (!short) {
      setUnavailable(true);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    try {
      const query = new URLSearchParams({ url: short.url.href });
      const response = await fetch(`/api/places/social-embed?${query}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const resolved: { embed: SocialEmbed | null } = response.ok ? await response.json() : { embed: null };
      if (controller.signal.aborted) return;
      if (resolved.embed) {
        setEmbed(resolved.embed);
        return;
      }
    } catch {
      if (controller.signal.aborted) return;
    } finally {
      if (request.current === controller) request.current = null;
    }
    setUnavailable(true);
    setLoading(false);
  }

  if (source.platform === 'video') return (
    <PlaceVideo src={source.url} title={title} />
  );

  if (!direct && !short) return (
    <div className="border-y bg-muted/30 px-4 py-5 text-sm text-muted-foreground">Open the original link to view this post.</div>
  );

  const layout = embed?.layout ?? direct?.layout ?? (short?.provider === 'facebook' && !short.url.pathname.startsWith('/share/r/') ? 'landscape' : 'portrait');
  const size = layout === 'landscape' ? 'aspect-video min-h-[200px] w-full' :
    layout === 'post' ? 'h-[34rem] w-full max-w-lg' : 'aspect-[9/16] min-h-[24rem] w-full max-w-[21rem]';

  return (
    <div className="grid justify-items-center border-y bg-muted/40">
      <div className={cn('relative grid place-items-center overflow-hidden', size, embed ? 'bg-black' : 'bg-linear-to-br from-primary/10 via-background to-muted')}>
        {embed ? (
          <iframe
            ref={frame}
            src={embed.src}
            title={title}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
            className="absolute inset-0 size-full border-0"
            onLoad={() => setLoading(false)}
            onError={() => { setLoading(false); setUnavailable(true); setEmbed(null); }}
          />
        ) : !loading && (
          <div className="grid justify-items-center gap-3 p-4 text-center">
            <button type="button" aria-label={unavailable ? 'Retry inline playback' : 'Play here'} onClick={openPlayer}
              className={buttonVariants({ className: 'min-h-11 gap-2 px-4 motion-safe:transition-colors' })}>
              <Play aria-hidden="true" className="size-4" />{unavailable ? 'Try again' : 'Play here'}
            </button>
            {unavailable && <p role="status" className="text-sm text-muted-foreground">The embedded player is unavailable. Use the original link below.</p>}
          </div>
        )}
        {loading && <div role="status" className={cn('pointer-events-none z-10 flex items-center gap-2 rounded-lg px-3 py-2 text-sm', embed ? 'bg-black/75 text-white' : 'bg-card text-muted-foreground')}>
          <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> Loading player…
        </div>}
      </div>
    </div>
  );
}

export function PlaceSocialMediaSources({ sources, placeName }: { sources: MediaSource[]; placeName: string }) {
  const [selected, setSelected] = useState(0);
  const headingId = useId();
  const index = selected < sources.length ? selected : 0;
  const source = sources[index];
  if (!source) return null;

  const title = source.title || `${getPlatformLabel(source.platform)} · ${placeName}`;

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <h2 id={headingId} className="flex items-center gap-2 text-xl font-bold">
        <Film aria-hidden="true" className="size-5 text-primary-ink" /> Videos and posts
      </h2>

      {sources.length > 1 && (
        <div role="group" aria-label="Choose a video or post" className="flex gap-2 overflow-x-auto py-1">
          {sources.map((item, position) => (
            <button key={`${item.url}-${position}`} type="button" onClick={() => setSelected(position)} aria-pressed={position === index}
              className="inline-flex min-h-11 max-w-60 shrink-0 items-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium text-muted-foreground transition-colors hover:border-primary/60 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary-ink">
              <SocialPlatformIcon platform={item.platform} />
              <span className="truncate">{item.title || getPlatformLabel(item.platform)}</span>
            </button>
          ))}
        </div>
      )}

      <article className="overflow-hidden rounded-2xl border bg-card">
        <header className="flex items-start gap-3 p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary-ink">
            <SocialPlatformIcon platform={source.platform} className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold wrap-anywhere sm:text-base">{title}</h3>
            {source.author && <p className="text-sm text-muted-foreground wrap-anywhere">{source.author}</p>}
          </div>
        </header>
        <SocialPlayer key={`${source.url}-${index}`} source={source} title={title} />
        <footer className="flex flex-wrap items-center gap-3 p-3 sm:px-4">
          <a href={source.url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'outline', className: 'min-h-10 w-full gap-2 sm:w-auto' })}>
            {getPlatformActionText(source.platform)} <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
          {source.platform === 'facebook' && (
            <p className="text-sm text-muted-foreground">Some videos can only be played on Facebook.</p>
          )}
        </footer>
      </article>
    </section>
  );
}
