'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Mail } from 'lucide-react';
import { Logo } from '@/components/layout/logo';

const sections = [
  {
    label: 'Explore',
    links: [
      { label: 'Map View', href: '/explore?view=map' },
      { label: 'Top Rated Places', href: '/explore?sort=highest_rated' },
      { label: 'Most Quiet Spots', href: '/explore?sort=most_hidden' },
      { label: 'Recently Added', href: '/explore?sort=newest' },
      { label: 'Lakes & Waterfalls', href: '/explore?category=waterfall' },
      { label: 'Temples & Viewpoints', href: '/explore?category=viewpoint' },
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
      { label: 'All 77 Districts', href: '/explore' },
    ],
  },
  {
    label: 'Community',
    links: [
      { label: 'Share a Place', href: '/submit' },
      { label: 'Community Guidelines', href: '/submit' },
      { label: 'How We Review', href: '/submit' },
      { label: 'Sign In', href: '/login' },
      { label: 'Your Profile', href: '/profile' },
    ],
  },
];

export function Footer() {
  const pathname = usePathname();

  if (pathname.startsWith('/admin')) return null;

  return (
    <footer className="border-t bg-muted/35">
      <div className="site-shell grid grid-cols-2 gap-x-5 gap-y-9 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)] md:gap-x-8 md:py-16">
        <div className="col-span-2 md:col-span-1">
          <Logo height={52} />
          <p className="mt-3 max-w-[40ch] text-sm leading-relaxed text-muted-foreground">
            Made by people who love exploring Nepal. We share peaceful
            trails, mountain lakes, quiet spots, and great local food
            across all 77 districts.
          </p>
          <a href="mailto:hello@hiddengemsnepal.org" className="trail-text-link mt-2">
            <Mail aria-hidden="true" className="size-4" /> Contact Us
          </a>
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
        <p>© 2026 HiddenGems Nepal. Helping you find quiet spots across Nepal.</p>
        <a href="https://github.com/safalbhujel/hidden-gems-nepal" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 hover:text-primary-ink">
          GitHub repository <ArrowRight aria-hidden="true" className="motion-arrow size-3.5" />
        </a>
      </div>
    </footer>
  );
}
