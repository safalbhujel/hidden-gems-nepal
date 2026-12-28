export interface ExplorerIdentity {
  username?: string | null;
  full_name: string | null;
  avatar_url: string | null;
}

export const profileNameMaxLength = 150;
export const profileNameError = `Enter your name using up to ${profileNameMaxLength} characters.`;

export function parseProfileName(value: unknown) {
  const name = typeof value === 'string' ? value.trim() : '';
  return name && name.length <= profileNameMaxLength && !name.includes('\0') ? name : null;
}

export function explorerName(profile?: ExplorerIdentity | null) {
  const username = profile?.username?.trim();
  return profile?.full_name?.trim() || (username ? `@${username}` : 'Community member');
}

export function explorerHref(id?: string | null) {
  return id && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
    ? `/explorers/${id}`
    : null;
}
