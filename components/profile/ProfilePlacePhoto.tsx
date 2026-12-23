'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import { isHttpUrl } from '@/lib/utils/geo';
import { canOptimizePlaceImage } from '@/lib/utils/media';

export function getProfilePlacePhotos(images: Array<{ image_url: string; sort_order: number | null }> = []) {
  return [...new Set([...images]
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map(({ image_url }) => image_url?.trim())
    .filter((url) => url && (isHttpUrl(url) || (url.startsWith('/') && !url.startsWith('//')))))];
}

export function ProfilePlacePhoto({ photos, name }: { photos: string[]; name: string }) {
  const [attempts, setAttempts] = useState<Record<string, 'direct' | 'failed'>>({});
  const src = photos.find((url) => attempts[url] !== 'failed');

  if (!src) {
    return (
      <span className="absolute inset-0 flex items-center justify-center gap-2 px-3 text-center text-sm text-muted-foreground">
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
      alt={name}
      fill
      unoptimized={!optimized}
      sizes="(max-width: 639px) 92vw, (max-width: 767px) 46vw, 360px"
      className="object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.03]"
      onError={() => {
        const next = optimized && isHttpUrl(src) ? 'direct' : 'failed';
        setAttempts((current) => ({ ...current, [src]: next }));
      }}
    />
  );
}
