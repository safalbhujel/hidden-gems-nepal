import Link from 'next/link'
import Image from 'next/image'
import { Activity, ArrowRight, ArrowUpRight, Clock3, Globe, MapPin, Star, Users } from 'lucide-react'
import { requireAdminPage } from '@/lib/operations/access'
import { HERO_DEMO_PHOTOS, PHOTO_LICENSES } from '@/lib/utils/hero-photo'
import { recordHref } from '@/lib/operations/records'

const landscape = HERO_DEMO_PHOTOS.find(({ src }) => src === '/hero/dhakmar.webp') ?? HERO_DEMO_PHOTOS[0]

export default async function ConsoleOverview() {
  const { supabase } = await requireAdminPage()
  const [pending, published, reviews, profiles, submissions, audit] = await Promise.all([
    supabase.from('places').select('id', { count: 'exact', head: true }).eq('status', 'PENDING').is('deleted_at', null),
    supabase.from('places').select('id', { count: 'exact', head: true }).eq('status', 'APPROVED').is('deleted_at', null),
    supabase.from('reviews').select('id', { count: 'exact', head: true }),
    supabase.from('profiles').select('id', { count: 'exact', head: true }),
    supabase.from('places').select('id,name,districts(name)').eq('status', 'PENDING').is('deleted_at', null)
      .order('updated_at', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).limit(5),
    supabase.from('admin_audit_logs').select('id, action, resource, created_at').order('created_at', { ascending: false }).limit(5),
  ])
  const cards = [
    ['Needs review', pending.count, Clock3, '/admin/places?status=PENDING', 'amber'],
    ['Published places', published.count, Globe, '/admin/places?status=APPROVED', 'green'],
    ['Visitor reviews', reviews.count, Star, '/admin/reviews', 'rose'],
    ['Community profiles', profiles.count, Users, '/admin/profiles', 'slate'],
  ] as const

  return <>
    <header className="ops-hero">
      <Image src={landscape.src} fill sizes="(max-width: 800px) 100vw, 75vw" alt="" loading="eager" decoding="async" fetchPriority="high" className="ops-hero-image" />
      <div className="ops-hero-content">
        <h1>Overview</h1>
        <p>Review community submissions and manage the places travelers discover across Nepal.</p>
        <Link href="/admin/places?status=PENDING" className="ops-button">Review submissions <ArrowRight size={17} aria-hidden="true" /></Link>
      </div>
      {landscape.credit && <p className="ops-hero-credit">
        {landscape.name} · <a href={landscape.credit.source} target="_blank" rel="noopener noreferrer">{landscape.credit.author}</a> · <a href={PHOTO_LICENSES[landscape.credit.license]} target="_blank" rel="noopener noreferrer">{landscape.credit.license}</a>
      </p>}
    </header>
    <div className="ops-metrics">
      {cards.map(([label, count, Icon, href, tone]) => <Link className="ops-metric" data-tone={tone} key={label} href={href}>
        <span className="ops-metric-icon"><Icon aria-hidden="true" size={20} /></span>
        <ArrowUpRight aria-hidden="true" size={17} className="ops-metric-arrow" />
        <strong>{count === null ? 'Unavailable' : count.toLocaleString()}</strong>
        <span>{label}</span>
      </Link>)}
    </div>
    <div className="ops-split">
      <section className="ops-panel">
        <div className="ops-panel-heading"><h2>Review queue</h2><Link href="/admin/places?status=PENDING" className="ops-link">Open queue <ArrowUpRight size={14} aria-hidden="true" /></Link></div>
        {submissions.error ? <p>Could not load the queue.</p> : submissions.data?.length ? (
          <ul className="ops-list">{submissions.data.map((place) => {
            const relation = place.districts as { name: string } | { name: string }[] | null
            const district = Array.isArray(relation) ? relation[0]?.name : relation?.name
            return <li key={place.id}>
              <Link className="ops-list-entry" href={recordHref('places', place.id)} prefetch={false}>
                <span className="ops-list-icon"><MapPin size={17} aria-hidden="true" /></span>
                <span className="ops-list-main"><strong>{place.name}</strong>{district && <span>{district}</span>}</span>
                <span className="ops-status pending">Pending</span>
              </Link>
            </li>
          })}</ul>
        ) : <p>No places are waiting for review.</p>}
      </section>
      <section className="ops-panel">
        <div className="ops-panel-heading"><h2>Recent changes</h2><Link href="/admin/audit" className="ops-link">Audit log <ArrowUpRight size={14} aria-hidden="true" /></Link></div>
        {audit.error ? <p>Could not load the audit log.</p> : audit.data?.length ? (
          <ul className="ops-list">{audit.data.map((entry) => <li key={entry.id}><Link className="ops-list-entry" href={recordHref('audit', entry.id)} prefetch={false}>
            <span className="ops-list-icon"><Activity size={17} aria-hidden="true" /></span>
            <span className="ops-list-main"><strong>{entry.action.replaceAll('.', ' ')}</strong><span>{entry.resource.replaceAll('_', ' ')}</span></span>
            <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleDateString('en-GB', { timeZone: 'Asia/Kathmandu' })}</time>
          </Link></li>)}</ul>
        ) : <p>Staff changes will appear here.</p>}
      </section>
    </div>
  </>
}
