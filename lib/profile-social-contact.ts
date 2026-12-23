export const socialContactFields = ['instagram_username', 'facebook_url', 'whatsapp_number'] as const;

type SocialContactField = (typeof socialContactFields)[number];

export type SocialContact = Partial<Record<SocialContactField, string | null>>;

export const socialContactInputLimit = 250;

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
  const number = input.replace(/[ ().-]/g, '');
  return /^\+[1-9][0-9]{6,14}$/.test(number) ? number : null;
}

const socialContactRules = {
  instagram_username: {
    normalize: instagramUsername,
    error: 'Enter an Instagram username or profile link.',
  },
  facebook_url: {
    normalize: facebookUrl,
    error: 'Enter a Facebook username or profile link.',
  },
  whatsapp_number: {
    normalize: whatsappNumber,
    error: 'Start your WhatsApp number with + and the country code.',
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
  }

  return { values };
}
