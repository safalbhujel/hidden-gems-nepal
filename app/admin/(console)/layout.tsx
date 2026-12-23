import Link from 'next/link'
import Image from 'next/image'
import { ArrowUpRight, LogOut, Settings, ShieldCheck } from 'lucide-react'
import { requireAdminPage } from '@/lib/operations/access'
import { signOutAdmin } from '@/lib/operations/sign-in'
import { MobileOperationsNav, OperationsNav } from '@/components/operations/OperationsNav'

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { claims } = await requireAdminPage()
  const email = typeof claims.email === 'string' ? claims.email : ''
  return <div className="ops-shell">
    <aside className="ops-sidebar">
      <Link href="/admin" className="ops-brand">
        <span className="ops-emblem"><Image src="/icons/hidden-gems-pin.svg" alt="" width={22} height={26} /></span>
        <span>HiddenGems Nepal</span>
      </Link>
      <OperationsNav />
      <div className="ops-sidebar-bottom">
        <Link className="ops-link" href="/" target="_blank" rel="noopener noreferrer" prefetch={false}>View website <ArrowUpRight size={15} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></Link>
      </div>
    </aside>
    <section className="ops-workspace" aria-label="Admin workspace">
      <header className="ops-topbar">
        <div className="ops-topbar-side">
          <MobileOperationsNav />
          <Link href="/admin" className="ops-console-label">Admin console</Link>
        </div>
        <div className="ops-topbar-side">
          <span className="ops-session"><ShieldCheck size={15} aria-hidden="true" /> Owner verified</span>
          <Link href="/admin/settings" className="ops-icon-button" aria-label="Admin settings"><Settings size={18} aria-hidden="true" /></Link>
          <span className="ops-owner" title={email || 'Site owner'} aria-label={email || 'Site owner'}>{email.slice(0, 1).toUpperCase() || 'O'}</span>
          <form action={signOutAdmin}>
            <button type="submit" className="ops-icon-button" aria-label="Sign out" title="Sign out"><LogOut size={17} aria-hidden="true" /></button>
          </form>
        </div>
      </header>
      <div className="ops-main">{children}</div>
    </section>
  </div>
}
