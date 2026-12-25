import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getGoogleAvatar, resolveUserAvatar } from '@/lib/constants/avatars';
import { authDestination, localPath } from '@/lib/security/redirect';
import { getProfileSetup, profileSetupDestination } from '@/lib/supabase/profile-setup';

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const destination = authDestination(requestUrl.searchParams.get('next'));
  const redirect = (path: string) => new NextResponse(null, {
    status: 303,
    headers: { Location: path, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  });
  const failed = () => redirect('/login?error=Sign-in%20could%20not%20be%20completed.');
  const code = requestUrl.searchParams.get('code');
  if (requestUrl.searchParams.has('error')) return failed();
  if (!code || code.length > 256) return redirect('/login');

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) return failed();

    const user = data.user;
    const profile = await getProfileSetup(user.id);
    const googlePhoto = getGoogleAvatar(user);
    const storedAvatar = profile?.avatar_url ?? null;
    if (profile && googlePhoto && googlePhoto !== storedAvatar && resolveUserAvatar(storedAvatar).isAutomatic) {
      const update = supabase.from('profiles').update({ avatar_url: googlePhoto }).eq('id', user.id);
      await (storedAvatar === null ? update.is('avatar_url', null) : update.eq('avatar_url', storedAvatar));
    }
    return redirect(profileSetupDestination(profile, localPath(destination)));
  } catch {
    return failed();
  }
}
