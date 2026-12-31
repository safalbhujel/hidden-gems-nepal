import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createSupabaseServerClient, getActiveUser, sessionCookies } from '@/lib/supabase/server';
import { supabaseCookieOptions } from '@/lib/supabase/public-config';
import { getGoogleAvatar, resolveUserAvatar } from '@/lib/constants/avatars';
import { authDestination, googleReturnCookie, localPath } from '@/lib/security/redirect';
import { getProfileSetup, profileSetupDestination } from '@/lib/supabase/profile-setup';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const store = await cookies();
  const next = store.get(googleReturnCookie)?.value;
  const redirect = (path: string) => new NextResponse(null, {
    status: 303,
    headers: { Location: path, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  });
  const failed = () => redirect('/login?error=Google%20sign-in%20failed.%20Please%20try%20again.');
  if (!next) return failed();
  store.set(googleReturnCookie, '', { ...supabaseCookieOptions, path: '/auth/callback', httpOnly: true, maxAge: 0 });
  // Never fall back to a session restored during account selection or leave
  // cookies written by the SDK during an unverified exchange.
  const rejectSession = () => {
    for (const { name } of sessionCookies(store)) store.delete(name);
    return failed();
  };
  const code = requestUrl.searchParams.get('code');
  if (requestUrl.searchParams.has('error') || !code || code.length > 256 || sessionCookies(store).length) return rejectSession();

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user || data.session?.user.id !== data.user.id || !sessionCookies(store).length) return rejectSession();

    const user = await getActiveUser(supabase);
    if (!user || user.id !== data.user.id ||
      !user.identities?.some(identity => identity.provider === 'google' && identity.user_id === user.id)) {
      return rejectSession();
    }
    const profile = await getProfileSetup(user.id);
    const googlePhoto = getGoogleAvatar(user);
    const storedAvatar = profile?.avatar_url ?? null;
    if (profile && googlePhoto && googlePhoto !== storedAvatar && resolveUserAvatar(storedAvatar).isAutomatic) {
      const update = supabase.from('profiles').update({ avatar_url: googlePhoto }).eq('id', user.id);
      await (storedAvatar === null ? update.is('avatar_url', null) : update.eq('avatar_url', storedAvatar));
    }
    return redirect(profileSetupDestination(profile, localPath(authDestination(next))));
  } catch {
    return rejectSession();
  }
}
