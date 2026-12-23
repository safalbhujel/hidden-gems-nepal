import type { User } from '@supabase/supabase-js';

export interface AvatarPreset {
  id: string;
  name: string;
  url: string;
}

export const NEPAL_AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'snow-leopard',
    name: 'Snow leopard',
    url: '/avatars/snow-leopard.svg',
  },
  {
    id: 'everest-summit',
    name: 'Climber',
    url: '/avatars/everest-summit.svg',
  },
  {
    id: 'red-panda',
    name: 'Red panda',
    url: '/avatars/red-panda.svg',
  },
  {
    id: 'danphe',
    name: 'Monal',
    url: '/avatars/danphe.svg',
  },
  {
    id: 'yak-nomad',
    name: 'Yak',
    url: '/avatars/yak-nomad.svg',
  },
  {
    id: 'monk-wisdom',
    name: 'Stupa',
    url: '/avatars/monk-wisdom.svg',
  },
  {
    id: 'sherpa-trailblazer',
    name: 'Sherpa guide',
    url: '/avatars/sherpa-trailblazer.svg',
  },
  {
    id: 'rhododendron',
    name: 'Flower',
    url: '/avatars/rhododendron.svg',
  },
  {
    id: 'gorkha-scout',
    name: 'Khukuri',
    url: '/avatars/gorkha-scout.svg',
  },
  {
    id: 'terai-rhino',
    name: 'Rhino',
    url: '/avatars/terai-rhino.svg',
  },
];

function parseWebAvatar(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function googlePhoto(value: unknown) {
  const url = parseWebAvatar(value);
  if (url?.protocol === 'https:' && !url.port && url.hostname.endsWith('.googleusercontent.com')) return url.href;
  return null;
}

export function getGoogleAvatar(user: Pick<User, 'identities' | 'user_metadata'> | null | undefined) {
  const googleIdentity = user?.identities?.find(({ provider }) => provider === 'google')?.identity_data;
  const metadata = user?.user_metadata;
  return googlePhoto(googleIdentity?.picture) ?? googlePhoto(googleIdentity?.avatar_url)
    ?? googlePhoto(metadata?.picture) ?? googlePhoto(metadata?.avatar_url);
}

export function resolveUserAvatar(profileAvatarUrl: string | null | undefined, googleAvatarUrl?: string | null) {
  const stored = profileAvatarUrl?.trim();
  const preset = NEPAL_AVATAR_PRESETS.find(({ id, url }) => id === stored || url === stored);
  if (preset) return { avatarUrl: preset.url, isAutomatic: false };

  const storedGoogle = googlePhoto(stored);
  if (stored && !storedGoogle && (parseWebAvatar(stored) || /^\/(?![/\\])/.test(stored))) {
    return { avatarUrl: stored, isAutomatic: false };
  }

  return { avatarUrl: storedGoogle || googleAvatarUrl || null, isAutomatic: true };
}
