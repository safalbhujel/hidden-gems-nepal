'use client'

import Link from 'next/link'
import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { Activity, Camera, Compass, HardDrive, LayoutDashboard, Map, MapPin, Menu, MessageCircle, Settings, Tags, UserRound, Users, Star } from 'lucide-react'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { views } from '@/lib/operations/catalog'

const groups = [
  { name: 'Destinations', links: [['places', MapPin], ['media', Camera], ['storage', HardDrive]] },
  { name: 'Geography & categories', links: [['categories', Compass], ['districts', Map], ['provinces', Map], ['tags', Tags]] },
  { name: 'Community', links: [['reviews', Star], ['comments', MessageCircle], ['users', Users], ['profiles', UserRound]] },
  { name: 'Console', links: [['audit', Activity], ['settings', Settings]] },
] as const

export function OperationsNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  return <nav aria-label="Staff console" className="ops-nav">
    <Link href="/admin" onNavigate={onNavigate} aria-current={pathname === '/admin' ? 'page' : undefined}><LayoutDashboard size={16} aria-hidden="true" /> Overview</Link>
    {groups.map(({ name, links }) => (
      <div className="ops-nav-group" key={name}>
        <p>{name}</p>
        {links.map(([slug, Icon]) => (
          <Link key={slug} href={`/admin/${slug}`} onNavigate={onNavigate}
            aria-current={pathname === `/admin/${slug}` ? 'page' : pathname.startsWith(`/admin/${slug}/`) ? 'location' : undefined}>
            <Icon size={16} aria-hidden="true" /> {slug === 'settings' ? 'Settings' : views[slug].title}
          </Link>
        ))}
      </div>
    ))}
  </nav>
}

export function MobileOperationsNav() {
  const [open, setOpen] = useState(false)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger aria-label="Open admin menu" className="ops-icon-button ops-mobile-menu"><Menu size={20} aria-hidden="true" /></SheetTrigger>
      <SheetContent side="left" className="ops-drawer ops-navigation-drawer">
        <header className="ops-drawer-heading"><SheetTitle>Admin menu</SheetTitle></header>
        <div className="ops-drawer-scroll">
          <OperationsNav onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  )
}
