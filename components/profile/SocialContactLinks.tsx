import type { SocialContact } from '@/lib/profile-social-contact';

export function SocialContactLinks({ contact, name }: { contact?: SocialContact; name: string }) {
  if (!contact) return null;

  const { instagram_username, facebook_url, whatsapp_number } = contact;
  const links = [
    { label: 'Instagram', href: instagram_username && `https://www.instagram.com/${instagram_username}/` },
    { label: 'Facebook', href: facebook_url },
    { label: 'WhatsApp', href: whatsapp_number && `https://wa.me/${whatsapp_number.slice(1)}` },
  ].filter((link) => link.href);

  if (!links.length) return null;

  return (
    <ul className="mt-1 flex flex-wrap gap-1.5" aria-label={`Social links for ${name}`}>
      {links.map(({ label, href }) => (
        <li key={label}>
          <a
            href={href ?? undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${name} on ${label}`}
            className="inline-flex min-h-8 items-center rounded-md border border-border px-2 text-xs font-medium text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}
