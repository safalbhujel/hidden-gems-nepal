'use client'

import { useEffect, useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, LoaderCircle, MapPin, Search } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { placeSearchFilter } from '@/lib/utils/place-search'
import { cn } from '@/lib/utils'

interface Suggestion {
  slug: string
  name: string
  district?: string
  category?: string
}

interface SearchResult {
  term: string
  suggestions: Suggestion[]
}

const POPULAR_SEARCHES = [
  { name: 'Hidden waterfalls', term: 'waterfall' },
  { name: 'Rooftop cafes', term: 'cafe' },
  { name: 'Secret viewpoints', term: 'viewpoint' },
  { name: 'Village trails', term: 'trail' },
]

function rank(name: string, term: string) {
  const label = name.toLowerCase()
  const query = term.toLowerCase()
  if (label === query) return 3
  if (label.startsWith(query)) return 2
  return label.includes(query) ? 1 : 0
}

async function findSuggestions(term: string, signal: AbortSignal): Promise<Suggestion[]> {
  const { data, error } = await createSupabaseBrowserClient()
    .from('places')
    .select('slug, name, districts ( name ), categories ( name )')
    .eq('status', 'APPROVED')
    .or(placeSearchFilter(term))
    .limit(8)
    .abortSignal(signal)

  if (error || !data) return []
  return data.map((row) => ({
    slug: row.slug,
    name: row.name,
    district: (Array.isArray(row.districts) ? row.districts[0] : row.districts)?.name,
    category: (Array.isArray(row.categories) ? row.categories[0] : row.categories)?.name,
  })).sort((a, b) => rank(b.name, term) - rank(a.name, term))
}

interface SmartSearchBarProps {
  placeholder?: string
  className?: string
}

export function SmartSearchBar({ placeholder = 'Search places…', className }: SmartSearchBarProps) {
  const router = useRouter()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<SearchResult | null>(null)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const term = query.trim()

  useEffect(() => {
    if (!open || term.length < 2) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const suggestions = await findSuggestions(term, controller.signal)
        if (!controller.signal.aborted) setResult({ term, suggestions })
      } catch {
        if (!controller.signal.aborted) setResult({ term, suggestions: [] })
      }
    }, 250)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [open, term])

  const suggestions = result?.term === term ? result.suggestions : []
  const pending = open && term.length >= 2 && result?.term !== term
  const searchHref = (value: string) => '/explore?search=' + encodeURIComponent(value)
  const options = term
    ? suggestions.map(({ slug, name, district, category }) => ({
        name,
        href: '/places/' + encodeURIComponent(slug),
        context: [district, category].filter(Boolean).join(' · '),
      }))
    : POPULAR_SEARCHES.map(({ name, term }) => ({ name, href: searchHref(term), context: '' }))
  const expanded = open && options.length > 0

  function navigate(href: string) {
    setOpen(false)
    setActiveIndex(-1)
    router.push(href)
  }

  return (
    <form
      action="/explore"
      className={cn('relative w-full text-left text-foreground', className)}
      onSubmit={(event) => {
        event.preventDefault()
        if (term) navigate(searchHref(term))
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false)
          setActiveIndex(-1)
        }
      }}
    >
      <div className="relative">
        {pending ? (
          <LoaderCircle aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 animate-spin text-muted-foreground" />
        ) : (
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
        )}
        <input
          type="search"
          name="search"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          value={query}
          placeholder={placeholder}
          aria-label="Search places"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={expanded && options[activeIndex] ? listId + '-' + activeIndex : undefined}
          className="h-14 w-full min-w-0 rounded-xl border border-input bg-background pr-21 pl-10 text-base outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-ring focus:ring-3 focus:ring-ring/25"
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
            setActiveIndex(-1)
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Escape' && open) {
              event.preventDefault()
              setOpen(false)
              setActiveIndex(-1)
            }
            if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && options.length > 0) {
              event.preventDefault()
              setOpen(true)
              setActiveIndex((index) => event.key === 'ArrowDown'
                ? Math.min(index + 1, options.length - 1)
                : Math.max(index - 1, 0))
            }
            if (event.key === 'Enter' && expanded && options[activeIndex]) {
              event.preventDefault()
              navigate(options[activeIndex].href)
            }
          }}
        />
        <button
          type="submit"
          className="absolute top-1/2 right-1.5 inline-flex h-11 -translate-y-1/2 items-center justify-center rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-foreground transition-[background-color,scale] duration-150 hover:bg-[color-mix(in_srgb,var(--color-primary),black_10%)] motion-safe:active:scale-[0.98]"
        >
          Search
        </button>
      </div>

      <span className="sr-only" role="status">{pending ? 'Finding places…' : ''}</span>
      {expanded && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-border bg-popover shadow-lg">
          {!term && <p className="px-4 pt-3 pb-1 text-xs font-semibold text-muted-foreground">Popular Searches</p>}
          <ul id={listId} role="listbox" aria-label={term ? 'Matching places' : 'Popular searches'} className="max-h-60 overflow-auto p-1.5">
            {options.map(({ href, name, context }, index) => (
              <li
                id={listId + '-' + index}
                key={href}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => navigate(href)}
                className={cn('flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors', index === activeIndex && 'bg-muted')}
              >
                {term
                  ? <MapPin aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  : <Search aria-hidden="true" className="size-4 shrink-0 text-primary" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{name}</span>
                  {context && <span className="block truncate text-xs text-muted-foreground">{context}</span>}
                </span>
                <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  )
}
