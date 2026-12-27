'use client'

import { useEffect, useRef, useTransition, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'

const SEARCH_DELAY = 250

export function ResourceFilters({ action, appliedFilters, canClear, children }: {
  action: string
  appliedFilters: string
  canClear: boolean
  children: ReactNode
}) {
  const router = useRouter()
  const currentQuery = useSearchParams().toString()
  const formRef = useRef<HTMLFormElement>(null)
  const timer = useRef<number>(undefined)
  const requestedQuery = useRef<string>(undefined)
  const [pending, startTransition] = useTransition()

  useEffect(() => () => window.clearTimeout(timer.current), [])

  useEffect(() => {
    if (requestedQuery.current === currentQuery) return
    window.clearTimeout(timer.current)
    const applied = new URLSearchParams(appliedFilters)
    for (const field of Array.from(formRef.current?.elements ?? [])) {
      if (field instanceof HTMLSelectElement || (field instanceof HTMLInputElement && field.type !== 'hidden')) {
        field.value = applied.get(field.name) ?? ''
      }
    }
  }, [appliedFilters, currentQuery])

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    window.clearTimeout(timer.current)
    const params = new URLSearchParams()
    for (const [name, value] of new FormData(event.currentTarget)) {
      if (typeof value === 'string' && value.trim()) params.set(name, value.trim())
    }
    const query = params.toString()
    if (!pending && query === currentQuery) return
    requestedQuery.current = query
    startTransition(() => router.replace(query ? `${action}?${query}` : action, { scroll: false }))
  }

  function schedule(event: FormEvent<HTMLFormElement>) {
    window.clearTimeout(timer.current)
    const form = event.currentTarget
    if (event.target instanceof HTMLSelectElement) {
      form.requestSubmit()
    } else {
      timer.current = window.setTimeout(() => {
        if (form.matches(':valid')) form.requestSubmit()
      }, SEARCH_DELAY)
    }
  }

  return (
    <form ref={formRef} action={action} method="get" className="ops-filters" role="search" aria-label="Filter records" onChange={schedule} onSubmit={apply}>
      {children}
      {canClear && (
        <Link href={action} className="ops-link" scroll={false} onNavigate={() => {
          window.clearTimeout(timer.current)
          requestedQuery.current = undefined
        }}>Clear filters</Link>
      )}
      <span role="status" className={pending ? 'ops-filter-status' : 'sr-only'}>{pending ? 'Updating results…' : ''}</span>
      <noscript><button type="submit" className="ops-button ops-secondary">Apply filters</button></noscript>
    </form>
  )
}
