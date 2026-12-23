'use client'

import Link, { useLinkStatus } from 'next/link'
import { useFormStatus } from 'react-dom'
import { LayoutGrid, LoaderCircle, Map, SlidersHorizontal } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'

export function ExploreFilterSubmit() {
  const { pending } = useFormStatus()
  const Icon = pending ? LoaderCircle : SlidersHorizontal

  return (
    <button
      type="submit"
      aria-busy={pending}
      className={buttonVariants({ className: 'min-h-11 min-w-32 gap-2 px-4' })}
    >
      <Icon aria-hidden="true" className={pending ? 'size-4 motion-safe:animate-spin' : 'size-4'} />
      {pending ? 'Applying…' : 'Apply filters'}
    </button>
  )
}

function ViewLabel({ view }: { view: 'grid' | 'map' }) {
  const { pending } = useLinkStatus()
  const Icon = pending ? LoaderCircle : view === 'map' ? Map : LayoutGrid

  return (
    <>
      <Icon aria-hidden="true" className={pending ? 'size-4 motion-safe:animate-spin' : 'size-4'} />
      {view === 'map' ? 'Map' : 'Grid'}
      {pending && <span role="status" className="sr-only">Loading {view} view…</span>}
    </>
  )
}

export function ExploreViewNavigation({ viewMode, gridHref, mapHref }: {
  viewMode: 'grid' | 'map'
  gridHref: string
  mapHref: string
}) {
  return (
    <nav aria-label="Explore view" className="inline-flex items-center gap-1 rounded-xl border bg-muted/40 p-1">
      {([{ view: 'grid', href: gridHref }, { view: 'map', href: mapHref }] as const).map(({ view, href }) => (
        <Link
          key={view}
          href={href}
          scroll={false}
          aria-current={viewMode === view ? 'page' : undefined}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-muted-foreground transition-colors duration-120 hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:text-primary-ink"
        >
          <ViewLabel view={view} />
        </Link>
      ))}
    </nav>
  )
}
