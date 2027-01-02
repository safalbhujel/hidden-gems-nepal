import { redirect } from 'next/navigation';
import { SessionUnavailable } from '@/components/auth/SessionUnavailable';
import { UnifiedAuthFlow } from '@/components/auth/UnifiedAuthFlow';
import { authDestination, localPath } from '@/lib/security/redirect';
import { getSafeServerUser } from '@/lib/supabase/server';

export async function AuthEntry({ mode, searchParams }: {
  mode: 'login' | 'signup';
  searchParams: Promise<{ redirectedFrom?: string | string[] }>;
}) {
  const { user, unavailable } = await getSafeServerUser();
  if (unavailable) return <SessionUnavailable />;
  if (user) redirect(localPath(authDestination((await searchParams).redirectedFrom)));

  return (
    <div className="account-shell">
      <UnifiedAuthFlow defaultMode={mode} />
    </div>
  );
}
