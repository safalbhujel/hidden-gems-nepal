import Link from 'next/link'
import { BadgeCheck, Clock3 } from 'lucide-react'
import { CategoryIcon } from '@/components/icons/CategoryIcon'
import { PlaceCardFrame, PlaceCardLocation } from '@/components/places/PlaceCardFrame'
import type { PendingPlacePreview, VerificationFilter } from '@/lib/types/places'
import { cn } from '@/lib/utils'

export const VERIFICATION_FILTERS = [
  { value: 'all', label: 'All places' },
  { value: 'verified', label: 'Verified' },
  { value: 'pending', label: 'Verification pending' },
] as const

export function VerificationFilters({ value, onChange, links }: {
  value: VerificationFilter
  onChange?: (filter: VerificationFilter) => void
  links?: Record<VerificationFilter, string>
}) {
  return (
    <div role="group" aria-label="Filter by verification" className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border bg-muted/40 p-1">
      {VERIFICATION_FILTERS.map(({ value: filter, label }) => {
        const selected = filter === value
        const className = cn('inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold transition-colors duration-120',
          selected ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:bg-background/70 hover:text-foreground')
        return links ? (
          <Link key={filter} href={links[filter]} scroll={false} prefetch={false} aria-current={selected ? 'page' : undefined} className={className}>{label}</Link>
        ) : (
          <button key={filter} type="button" aria-pressed={selected} className={className} onClick={() => onChange?.(filter)}>{label}</button>
        )
      })}
    </div>
  )
}

export function VerificationBadge({ pending = false }: { pending?: boolean }) {
  const Icon = pending ? Clock3 : BadgeCheck
  return (
    <span className={cn('inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs leading-none font-semibold whitespace-nowrap',
      pending ? 'border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300' : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300')}>
      <Icon aria-hidden="true" className="size-3.5" />
      {pending ? 'Verification pending' : 'Verified'}
    </span>
  )
}

export function PendingPlaceCard({ place }: { place: PendingPlacePreview }) {
  return (
    <PlaceCardFrame
      media={
        <div className="absolute inset-0 grid place-items-center bg-linear-to-br from-primary/12 via-muted/40 to-card" aria-hidden="true">
          <span className="grid size-16 place-items-center rounded-2xl border border-primary/20 bg-background text-primary-ink">
            <CategoryIcon slug={place.category?.slug} name={place.category?.name} icon={place.category?.icon} className="size-8" />
          </span>
        </div>
      }
      location={<PlaceCardLocation district={place.district} />}
      title={place.name}
      status={<VerificationBadge pending />}
      summary={place.category?.name}
      footer={<p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">Photos and directions appear after verification.</p>}
    />
  )
}
