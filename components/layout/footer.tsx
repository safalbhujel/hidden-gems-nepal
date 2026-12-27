'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Mail, Phone } from 'lucide-react';
import { CookieSettingsButton } from './cookie-preferences';
import { contact } from '@/lib/constants/contact';
import styles from './footer.module.css';

const sections = [
  {
    label: 'Explore',
    links: [
      { label: 'Interactive map', href: '/explore?view=map#explore-results' },
      { label: 'Top rated places', href: '/explore?sort=highest_rated' },
      { label: 'Most hidden places', href: '/explore?sort=most_hidden' },
      { label: 'Nature escapes', href: '/explore?category=nature-escapes' },
      { label: 'Views & sunsets', href: '/explore?category=views-sunsets' },
    ],
  },
  {
    label: 'Community',
    links: [
      { label: 'Sign in', href: '/login' },
      { label: 'Your profile', href: '/profile' },
      { label: 'FAQ', href: '/faq' },
    ],
  },
  {
    label: 'Regional guides',
    links: [
      { label: 'Kathmandu', href: '/explore?district=kathmandu' },
      { label: 'Pokhara & Kaski', href: '/explore?district=kaski' },
      { label: 'Solukhumbu · Everest', href: '/explore?district=solukhumbu' },
      { label: 'Mustang', href: '/explore?district=mustang' },
      { label: 'Ilam & tea hills', href: '/explore?district=ilam' },
      { label: 'Chitwan', href: '/explore?district=chitwan' },
      { label: 'All 77 districts', href: '/#home-districts' },
    ],
  },
];

export function Footer({ copyrightYear }: { copyrightYear: string }) {
  const pathname = usePathname();

  if (pathname.startsWith('/admin')) return null;

  return (
    <footer id="site-footer" className={styles.footer}>
      <div className={`site-shell ${styles.shell}`}>
        <div className={styles.upper}>
          <div className={styles.lead}>
            <Link href="/submit" prefetch={false} className={styles.contribute}>
              <span>Share a place</span>
              <ArrowUpRight aria-hidden="true" size={23} strokeWidth={1.75} />
            </Link>
            <address className={styles.contact}>
              <a href={contact.mailto} className={styles.textLink}>
                <Mail aria-hidden="true" size={16} strokeWidth={1.75} /> Email us
              </a>
              <a href={contact.tel} className={styles.textLink}>
                <Phone aria-hidden="true" size={16} strokeWidth={1.75} /> {contact.phone}
              </a>
            </address>
          </div>
          <div className={styles.navigation}>
            {sections.map(({ label, links }) => (
              <nav key={label} className={styles.group} aria-label={label}>
                <h2>{label}</h2>
                <ul>
                  {links.map(({ label, href }) => (
                    <li key={href}>
                      <Link href={href} prefetch={false} className={styles.textLink}>{label}</Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <Link
          href="/"
          prefetch={false}
          aria-label="HiddenGems Nepal home"
          className={styles.wordmark}
          onNavigate={(event) => {
            if (pathname !== '/' || window.location.search) return;
            event.preventDefault();
            if (window.location.hash) window.history.replaceState(window.history.state, '', '/');
            document.getElementById('main-content')?.focus({ preventScroll: true });
            window.scrollTo(0, 0);
          }}
        >
          <span className={styles.brandName}><span>HiddenGems</span> <span>Nepal</span></span>
          <Image src="/icons/hidden-gems-pin.svg" alt="" width={112} height={112} className={styles.mark} />
        </Link>
        <div className={styles.utility}>
          <p>© {copyrightYear} HiddenGems Nepal</p>
          <div className={styles.utilityLinks}>
            <CookieSettingsButton />
            <a href="https://github.com/safalbhujel/hidden-gems-nepal" target="_blank" rel="noreferrer" className={styles.textLink}>
              GitHub repository <ArrowUpRight aria-hidden="true" size={14} strokeWidth={1.75} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
