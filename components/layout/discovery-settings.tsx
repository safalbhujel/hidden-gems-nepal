'use client'

import { Film, Type } from 'lucide-react'
import { VERIFICATION_FILTERS } from '@/components/places/PlaceVerification'
import { useSitePreference } from '@/lib/site-preferences'
import type { VerificationFilter } from '@/lib/types/places'

export function DiscoverySettings() {
  const [feed, setFeed] = useSitePreference('feed')
  const [photos, setPhotos] = useSitePreference('photos')
  const [headline, setHeadline] = useSitePreference('headline')
  const toggles = [
    { icon: Film, label: 'Autoplay homepage photos', detail: 'Swipe or use the arrow keys to change photos manually at any time.', checked: photos === 'on', change: setPhotos },
    { icon: Type, label: 'Rotate the Share a Place headline', detail: 'Show a single word when the rotation is off.', checked: headline === 'on', change: setHeadline },
  ] as const

  return (
    <section aria-labelledby="site-discovery" className="mt-5 rounded-2xl border bg-card p-5 sm:p-7">
      <h2 id="site-discovery" className="text-xl font-semibold tracking-tight">Discovery</h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">Preferences are saved in this browser.</p>
      <label className="flex flex-wrap items-center justify-between gap-3 border-t py-4 text-sm font-semibold">
        Default homepage feed
        <select className="min-h-11 rounded-lg border bg-background px-3 font-normal" value={feed} onChange={(event) => setFeed(event.target.value as VerificationFilter)}>
          {VERIFICATION_FILTERS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {toggles.map(({ icon: Icon, label, detail, checked, change }) => (
        <label key={label} className="flex cursor-pointer items-center gap-3 border-t py-4 last:pb-0">
          <Icon aria-hidden="true" className="size-5 shrink-0 text-primary-ink" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{label}</span>
            <span className="block text-xs text-muted-foreground">{detail}</span>
          </span>
          <input type="checkbox" role="switch" aria-label={label} className="size-5 shrink-0 accent-primary-ink" checked={checked} onChange={(event) => change(event.target.checked ? 'on' : 'off')} />
        </label>
      ))}
    </section>
  )
}
