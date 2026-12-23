'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import { canOptimizePlaceImage } from '@/lib/utils/media';

export function ProfilePlacePhoto({ photos, name, decorative = false, sizes = '(max-width: 639px) 92vw, (max-width: 1023px) 46vw, 360px' }: {
  photos: string[]; name: string; decorative?: boolean; sizes?: string
}) {
  const [attempts, setAttempts] = useState<Record<string, 'direct' | 'failed'>>({});
  const src = photos.find((url) => attempts[url] !== 'failed');

  if (!src) {
    return (
      <span aria-hidden={decorative || undefined} className="absolute inset-0 flex items-center justify-center gap-2 px-3 text-center text-sm text-muted-foreground">
        <ImageOff aria-hidden="true" className="size-4 shrink-0" />
        {photos.length ? 'Photo unavailable' : 'No photos yet'}
      </span>
    );
  }

  const optimized = canOptimizePlaceImage(src) && attempts[src] !== 'direct';

  return (
    <Image
      key={`${src}:${optimized}`}
      src={src}
      loading="lazy"
      decoding="async"
      alt={decorative ? '' : name}
      fill
      unoptimized={!optimized}
      sizes={sizes}
      className="object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.03]"
      onError={() => {
        const next = optimized ? 'direct' : 'failed';
        setAttempts((current) => ({ ...current, [src]: next }));
      }}
    />
  );
}
