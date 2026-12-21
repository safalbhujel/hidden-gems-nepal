'use client';

import { UserRound } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

export function UserAvatar({ src, label, className }: {
  src?: string | null;
  label?: string;
  className?: string;
}) {
  return (
    <Avatar
      key={src}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('overflow-hidden', className)}
    >
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback className="rounded-none bg-muted text-muted-foreground">
        <UserRound aria-hidden="true" className="size-1/2" />
      </AvatarFallback>
    </Avatar>
  );
}
