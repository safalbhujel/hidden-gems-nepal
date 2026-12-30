'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

export function PlaceVideo({ src, title, inCard = false }: { src: string; title: string; inCard?: boolean }) {
  const player = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  // Seek to the start so a frame can render before the visitor presses play.
  const previewSrc = src.includes('#') ? src : `${src}#t=0.001`;

  return (
    <div className={inCard ? 'absolute inset-0 flex flex-col bg-black' : undefined}>
      <video
        ref={player}
        src={previewSrc}
        aria-label={title}
        controls
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
        onLoadedData={() => setFailed(false)}
        className={inCard ? 'min-h-0 w-full flex-1 object-contain' : 'block aspect-video w-full bg-black object-contain'}
      />
      {failed && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-y bg-muted px-4 py-2 text-sm text-muted-foreground">
          <p role="status">The video couldn’t load.</p>
          <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => player.current?.load()}>
            Reload video
          </Button>
        </div>
      )}
    </div>
  );
}
