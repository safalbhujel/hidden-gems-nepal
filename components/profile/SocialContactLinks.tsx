import { SocialPlatformIcon } from '@/components/ui/social-platform-icon';
import { socialContactDestination, type SocialContact } from '@/lib/profile-social-contact';

export function SocialContactLinks({ contact = {}, name, emptyLabel }: { contact?: SocialContact; name: string; emptyLabel?: string }) {
  const links = ([
    { label: 'Instagram', platform: 'instagram', href: socialContactDestination(contact, 'instagram_username') },
    { label: 'Facebook', platform: 'facebook', href: socialContactDestination(contact, 'facebook_url') },
    { label: 'WhatsApp', platform: 'whatsapp', href: socialContactDestination(contact, 'whatsapp_number') },
  ] as const).filter(({ href }) => href || emptyLabel);

  if (!links.length) return null;

  return (
    <ul className="mt-1 flex flex-wrap gap-1.5" aria-label={`Social links for ${name}`}>
      {links.map(({ label, platform, href }) => (
        <li key={label}>
          {href ? <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${name} on ${label}`}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-border px-2 text-xs font-medium text-foreground transition-colors hover:border-primary hover:text-primary-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <SocialPlatformIcon platform={platform} />
            {label}
          </a> : (
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-border px-2 text-xs">
              <SocialPlatformIcon platform={platform} className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="font-medium">{label}</span>
              <span className="text-muted-foreground">{emptyLabel}</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
