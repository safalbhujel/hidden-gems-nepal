'use client';

import { UserRound } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

export function UserAvatar({ src, label, className, loading = 'lazy' }: {
  src?: string | null;
  label?: string;
  className?: string;
  loading?: 'eager' | 'lazy';
}) {
  return (
    <Avatar
      key={src}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('overflow-hidden', className)}
    >
      {src && <AvatarImage src={src} alt="" keepMounted loading={loading} decoding="async" className="absolute inset-0 data-loading:opacity-0 data-error:opacity-0" />}
      <AvatarFallback className="rounded-none bg-muted text-muted-foreground">
        <UserRound aria-hidden="true" className="size-1/2" />
      </AvatarFallback>
    </Avatar>
  );
}
