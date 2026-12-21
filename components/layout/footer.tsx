'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Mail, Phone } from 'lucide-react';
import { Logo } from '@/components/layout/logo';
import { CookieSettingsButton } from './cookie-preferences';
import { contact } from '@/lib/constants/contact';

const sections = [
  {
    label: 'Explore',
    links: [
      { label: 'Interactive Map', href: '/explore?view=map#explore-results' },
      { label: 'Top Rated Places', href: '/explore?sort=highest_rated' },
      { label: 'Most Quiet Spots', href: '/explore?sort=most_hidden' },
      { label: 'Nature Escapes', href: '/explore?category=nature-escapes' },
      { label: 'Views & Sunsets', href: '/explore?category=views-sunsets' },
    ],
  },
  {
    label: 'Regional Guides',
    links: [
      { label: 'Kathmandu Valley', href: '/explore?district=kathmandu' },
      { label: 'Pokhara & Kaski', href: '/explore?district=kaski' },
      { label: 'Solukhumbu · Everest', href: '/explore?district=solukhumbu' },
      { label: 'Mustang & Annapurna', href: '/explore?district=mustang' },
      { label: 'Ilam & Eastern Tea Hills', href: '/explore?district=ilam' },
      { label: 'Chitwan & Terai Belt', href: '/explore?district=chitwan' },
      { label: 'Browse Districts', href: '/#home-districts' },
    ],
  },
  {
    label: 'Community',
    links: [
      { label: 'Share a Place', href: '/submit' },
      { label: 'Sign In', href: '/login' },
      { label: 'Your Profile', href: '/profile' },
      { label: 'FAQ', href: '/faq' },
    ],
  },
];

export function Footer({ copyrightYear }: { copyrightYear: string }) {
  const pathname = usePathname();

  if (pathname.startsWith('/admin')) return null;

  return (
    <footer className="border-t bg-muted/35">
      <div className="site-shell grid grid-cols-2 gap-x-4 gap-y-7 py-9 sm:grid-cols-3 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] md:gap-x-8 md:py-14">
        <div className="col-span-2 min-w-0 sm:col-span-3 md:col-span-1">
          <Logo height={52} />
          <p className="mt-3 max-w-[40ch] text-sm leading-relaxed text-muted-foreground">
            Made by people who love exploring Nepal. We share peaceful
            trails, mountain lakes, quiet spots, and great local food
            across all 77 districts.
          </p>
          <address className="mt-2 flex flex-wrap items-center gap-x-4 not-italic md:flex-col md:items-start">
            <a href={contact.mailto} className="trail-text-link text-sm">
              <Mail aria-hidden="true" className="size-4 shrink-0" />
              <span className="[overflow-wrap:anywhere]">{contact.email}</span>
            </a>
            <a href={contact.tel} className="trail-text-link text-sm">
              <Phone aria-hidden="true" className="size-4 shrink-0" /> {contact.phone}
            </a>
          </address>
        </div>
        {sections.map(({ label, links }) => (
          <nav key={label} aria-label={label}>
            <h2 className="border-b pb-3 text-sm font-semibold">{label}</h2>
            <ul className="mt-2">
              {links.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} prefetch={false} className="inline-block py-1.5 text-sm text-muted-foreground transition-colors hover:text-primary-ink focus-visible:text-primary-ink">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="site-shell flex flex-wrap justify-between gap-x-5 gap-y-2 border-t py-5 text-xs text-muted-foreground">
        <p>© {copyrightYear} HiddenGems Nepal</p>
        <CookieSettingsButton />
        <a href="https://github.com/safalbhujel/hidden-gems-nepal" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-primary-ink">
          GitHub repository <ArrowRight aria-hidden="true" className="motion-arrow size-3.5" />
        </a>
      </div>
    </footer>
  );
}
