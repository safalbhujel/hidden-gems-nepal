import Link from 'next/link';
import { UserAvatar } from '@/components/ui/user-avatar';
import { resolveUserAvatar } from '@/lib/constants/avatars';
import { explorerHref, explorerName, type ExplorerIdentity } from '@/lib/profile-identity';

export function ExplorerLink({ id, profile, prefix }: {
  id?: string | null;
  profile?: ExplorerIdentity | null;
  prefix?: string;
}) {
  const href = explorerHref(id);
  const name = explorerName(profile);
  const { avatarUrl } = resolveUserAvatar(profile?.avatar_url);
  const content = (
    <>
      <UserAvatar src={avatarUrl} className="size-9" />
      <span className="min-w-0 wrap-anywhere">
        {prefix && <span className="text-muted-foreground">{prefix} </span>}
        <span className="font-semibold">{name}</span>
      </span>
    </>
  );

  if (!href) return <span className="inline-flex min-w-0 items-center gap-2.5 text-sm">{content}</span>;

  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={`View ${name}'s profile`}
      className="inline-flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg text-sm text-foreground underline decoration-muted-foreground/60 underline-offset-3 hover:text-primary-ink focus-visible:outline-2 focus-visible:outline-primary-ink"
    >
      {content}
    </Link>
  );
}
