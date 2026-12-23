export interface ExplorerIdentity {
  username?: string | null;
  full_name: string | null;
  avatar_url: string | null;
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
