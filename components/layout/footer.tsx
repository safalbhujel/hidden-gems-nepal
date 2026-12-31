'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Mail, Phone } from 'lucide-react';
import { CookieSettingsButton } from './cookie-preferences';
import { contact } from '@/lib/constants/contact';
import { featuredDistricts } from '@/lib/constants/featured-districts';
import { legal } from '@/lib/constants/legal';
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
    label: 'Explore by district',
    links: [
      ...featuredDistricts.map(name => ({ label: name, href: `/explore?district=${name.toLowerCase()}` })),
      { label: 'All districts', href: '/explore' },
    ],
  },
];

export function Footer({ copyrightYear }: { copyrightYear: string }) {
  const pathname = usePathname();
  const wordmark = useRef<HTMLSpanElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [shimmering, setShimmering] = useState(false);

  useEffect(() => {
    const target = wordmark.current;
    if (!target || !('IntersectionObserver' in window)) return;

    let inView = false;
    const updateMotion = () => setShimmering(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (entry.intersectionRatio >= 0.35) setRevealed(true);
      updateMotion();
    }, { threshold: [0, 0.35] });
    observer.observe(target);
    document.addEventListener('visibilitychange', updateMotion);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', updateMotion);
    };
  }, [pathname]);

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
          <span ref={wordmark} className={styles.brandName} aria-hidden="true" data-revealed={revealed} data-shimmering={shimmering}>
            {['HiddenGems', 'Nepal'].map((word, index) => (
              <span key={word} className={styles.brandWord}>
                {[...word].map((letter, position) => (
                  <span
                    key={position}
                    className={styles.brandLetter}
                    data-letter={letter}
                    style={{ '--letter-index': index * 'HiddenGems'.length + position } as CSSProperties}
                  >{letter}</span>
                ))}
              </span>
            ))}
          </span>
          <Image src="/icons/hidden-gems-pin.svg" alt="" width={112} height={112} className={styles.mark} />
        </Link>
        <div className={styles.utility}>
          <p>© {copyrightYear} HiddenGems Nepal</p>
          <div className={styles.utilityLinks}>
            <Link href={legal.privacy.href} aria-current={pathname === legal.privacy.href ? 'page' : undefined} className={styles.textLink}>{legal.privacy.title}</Link>
            <Link href={legal.terms.href} aria-current={pathname === legal.terms.href ? 'page' : undefined} className={styles.textLink}>{legal.terms.title}</Link>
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
