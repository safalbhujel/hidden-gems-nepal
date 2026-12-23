export const socialContactFields = ['instagram_username', 'facebook_url', 'whatsapp_number'] as const;

type SocialContactField = (typeof socialContactFields)[number];

const originalLinkFields = {
  instagram_username: 'instagram_url',
  facebook_url: 'facebook_profile_url',
  whatsapp_number: 'whatsapp_url',
} as const;

export type SocialContact = Partial<Record<SocialContactField | (typeof originalLinkFields)[SocialContactField], string | null>>;

export const socialContactColumns = 'instagram_username, facebook_url, whatsapp_number, instagram_url, facebook_profile_url, whatsapp_url';

export const socialContactInputLimit = 250;

function secureProfileUrl(input: string, hosts: string[]) {
  if (!/^https:\/\/[a-z0-9.]+\//i.test(input) || /[\s\\\u0000-\u001f\u007f]/.test(input)) return null;
  const url = URL.canParse(input) ? new URL(input) : null;
  return url && hosts.includes(url.hostname) ? url : null;
}

function instagramUsername(input: string) {
  const username = input
    .replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)\/?(?:[?#].*)?$/i, '$1')
    .replace(/^@/, '')
    .toLowerCase();

  return /^[a-z0-9_](?:[a-z0-9_.]{0,28}[a-z0-9_])?$/.test(username) && !username.includes('..')
    ? username
    : null;
}

function facebookUrl(input: string) {
  const link = input.match(/^(?:https?:\/\/)?(?:(?:www|m)\.)?facebook\.com\/([^?#]+)(?:\?([^#]*))?(?:#.*)?$/i);
  const profile = link ? link[1].replace(/\/$/, '') : input.replace(/^@/, '');
  const id = profile.toLowerCase() === 'profile.php'
    ? new URLSearchParams(link?.[2]).get('id')
    : profile.match(/^people\/[^/]+\/([0-9]+)$/i)?.[1];

  if (id && /^[0-9]{1,30}$/.test(id)) return `https://www.facebook.com/profile.php?id=${id}`;

  if (profile.length > 100 || profile.toLowerCase().endsWith('.php') || !/^[a-z0-9]+(?:\.[a-z0-9]+)*$/i.test(profile)) {
    return null;
  }
  return `https://www.facebook.com/${profile}`;
}

function whatsappNumber(input: string) {
  const url = secureProfileUrl(input, ['wa.me', 'api.whatsapp.com']);
  const number = url?.hostname === 'wa.me'
    ? `+${url.pathname.slice(1).replace(/\/$/, '')}`
    : url?.pathname === '/send'
      ? `+${(url.searchParams.get('phone') ?? '').trim().replace(/^\+/, '')}`
      : input.replace(/[ ().-]/g, '');
  return /^\+[1-9][0-9]{6,14}$/.test(number) ? number : null;
}

const socialContactRules = {
  instagram_username: {
    normalize: instagramUsername,
    hosts: ['instagram.com', 'www.instagram.com'],
    link: (value: string) => `https://www.instagram.com/${value}/`,
    error: 'Enter an Instagram username or profile link.',
  },
  facebook_url: {
    normalize: facebookUrl,
    hosts: ['facebook.com', 'www.facebook.com', 'm.facebook.com'],
    link: (value: string) => value,
    error: 'Enter a Facebook username or profile link.',
  },
  whatsapp_number: {
    normalize: whatsappNumber,
    hosts: ['wa.me', 'api.whatsapp.com'],
    link: (value: string) => `https://wa.me/${value.slice(1)}`,
    error: 'Enter a WhatsApp link or a number starting with + and the country code.',
  },
};

export function parseSocialContact(formData: FormData, { omitBlank = false } = {}): { values: SocialContact } | { error: string } {
  const values: SocialContact = {};

  for (const field of socialContactFields) {
    const entry = formData.get(field);
    if (entry === null) continue;

    const { normalize, error } = socialContactRules[field];
    if (typeof entry !== 'string' || entry.length > socialContactInputLimit) return { error };

    const trimmed = entry.trim();
    if (!trimmed && omitBlank) continue;
    const value = trimmed ? normalize(trimmed) : null;
    if (trimmed && value === null) return { error };
    values[field] = value;
    values[originalLinkFields[field]] = value && secureProfileUrl(trimmed, socialContactRules[field].hosts) ? trimmed : null;
  }

  return { values };
}

export function socialContactInput(contact: SocialContact | null | undefined, field: SocialContactField) {
  return contact?.[originalLinkFields[field]] ?? contact?.[field] ?? '';
}

export function socialContactDestination(contact: SocialContact | undefined, field: SocialContactField) {
  const { normalize, hosts, link } = socialContactRules[field];
  const original = contact?.[originalLinkFields[field]];
  const stored = contact?.[field];
  const value = stored ? normalize(stored) : null;
  if (!value) return null;
  if (original && secureProfileUrl(original, hosts) && normalize(original) === value) return original;
  return link(value);
}
