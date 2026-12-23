'use client'

import { useEffect, useId, useRef, useState, useTransition, type Ref } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, LoaderCircle, MapPin, Search } from 'lucide-react'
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
  failed?: boolean
}

const POPULAR_SEARCHES = [
  { name: 'Hidden waterfalls', term: 'waterfall' },
  { name: 'Rooftop cafes', term: 'cafe' },
  { name: 'Secret viewpoints', term: 'viewpoint' },
  { name: 'Village trails', term: 'trail' },
]

const SITE_PAGES = [
  { name: 'Interactive Map', href: '/explore?view=map#explore-results', keywords: 'maps pins locations' },
  { name: 'Explore all places', href: '/explore', keywords: 'browse catalog categories' },
  { name: 'Browse districts', href: '/#home-districts', keywords: 'regions districts' },
  { name: 'Submit a Gem', href: '/submit', keywords: 'add share a place contribute' },
  { name: 'Frequently asked questions', href: '/faq', keywords: 'faq help contact support' },
  { name: 'Your profile', href: '/profile', keywords: 'saved bookmarks account submissions' },
]

function rank(name: string, term: string) {
  const label = name.toLowerCase()
  const query = term.toLowerCase()
  if (label === query) return 3
  if (label.startsWith(query)) return 2
  return label.includes(query) ? 1 : 0
}

async function findSuggestions(term: string, signal: AbortSignal): Promise<Suggestion[]> {
  const response = await fetch(`/api/places/suggestions?q=${encodeURIComponent(term)}`, { signal })
  if (!response.ok) throw new Error('Search suggestions are unavailable.')
  const suggestions: Suggestion[] = await response.json()
  return suggestions.sort((a, b) => rank(b.name, term) - rank(a.name, term))
}

interface SmartSearchBarProps {
  placeholder?: string
  className?: string
  inputRef?: Ref<HTMLInputElement>
  onNavigate?: () => void
  includeSitePages?: boolean
}

export function SmartSearchBar({ placeholder = 'Search places…', className, inputRef, onNavigate, includeSitePages = false }: SmartSearchBarProps) {
  const router = useRouter()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<SearchResult | null>(null)
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [navigating, startNavigation] = useTransition()
  const listRef = useRef<HTMLUListElement>(null)
  const keyboardNavigation = useRef(false)
  const term = query.trim()

  useEffect(() => {
    if (!open || term.length < 2) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const suggestions = await findSuggestions(term, controller.signal)
        if (!controller.signal.aborted) setResult({ term, suggestions })
      } catch {
        if (!controller.signal.aborted) setResult({ term, suggestions: [], failed: true })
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
  const pageOptions = includeSitePages
    ? SITE_PAGES.filter(({ name, keywords }) => `${name} ${keywords}`.toLowerCase().includes(term.toLowerCase()))
      .map(({ name, href }) => ({ name, href, context: 'Site page' }))
    : []
  const matches = term
    ? [...pageOptions, ...suggestions.map(({ slug, name, district, category }) => ({
        name,
        href: '/places/' + encodeURIComponent(slug),
        context: [district, category].filter(Boolean).join(' · '),
      }))]
    : includeSitePages ? pageOptions.slice(0, 3) : POPULAR_SEARCHES.map(({ name, term }) => ({ name, href: searchHref(term), context: '' }))
  const options = term && matches.length > 0
    ? [...matches, { name: `Search all places for “${term}”`, href: searchHref(term), context: '' }]
    : matches
  const expanded = open && options.length > 0

  useEffect(() => {
    const list = listRef.current
    const option = list?.children[activeIndex] as HTMLElement | undefined
    if (!keyboardNavigation.current || !list || !option) return

    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
    const bottom = option.offsetTop + option.offsetHeight
    if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  }, [activeIndex, expanded, options.length])

  function navigate(href: string) {
    setOpen(false)
    setActiveIndex(-1)
    startNavigation(() => {
      router.push(href)
      onNavigate?.()
    })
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
          ref={inputRef}
          type="search"
          name="search"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          enterKeyHint="search"
          value={query}
          placeholder={placeholder}
          aria-label={includeSitePages ? 'Search places and site pages' : 'Search places'}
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
              event.stopPropagation()
              setOpen(false)
              setActiveIndex(-1)
            }
            if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && options.length > 0) {
              event.preventDefault()
              keyboardNavigation.current = true
              setOpen(true)
              setActiveIndex((index) => event.key === 'ArrowDown'
                ? (index + 1) % options.length
                : index <= 0 ? options.length - 1 : index - 1)
            }
            if (event.key === 'Enter' && expanded && options[activeIndex]) {
              event.preventDefault()
              navigate(options[activeIndex].href)
            }
          }}
        />
        <button
          type="submit"
          aria-busy={navigating}
          className="absolute top-1/2 right-1.5 inline-flex h-11 w-[4.65rem] -translate-y-1/2 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-[background-color,scale] duration-120 hover:bg-[color-mix(in_srgb,var(--color-primary),black_10%)] motion-safe:active:scale-[0.98]"
        >
          {navigating ? <LoaderCircle aria-label="Searching" className="size-5 motion-safe:animate-spin" /> : 'Search'}
        </button>
      </div>

      <span className="sr-only" role="status">{navigating ? 'Opening results…' : pending ? 'Finding places…' : expanded && term ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}.` : ''}</span>
      {open && term.length >= 2 && result?.term === term && options.length === 0 && (
        <p role="status" className="mt-2 rounded-lg border bg-popover px-3 py-2 text-sm text-muted-foreground">
          {result.failed ? 'Suggestions are unavailable. Press Search to try the full results.' : 'No suggestions found. Try a different name or search the full catalog.'}
        </p>
      )}
      {expanded && (
        <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-border bg-popover shadow-lg">
          {!term && <p className="px-4 pt-3 pb-1 text-xs font-semibold text-muted-foreground">{includeSitePages ? 'Quick links' : 'Popular searches'}</p>}
          <ul ref={listRef} id={listId} role="listbox" aria-label={term ? 'Search results' : 'Suggested destinations'} className="relative max-h-60 overflow-auto overscroll-contain p-1.5">
            {options.map(({ href, name, context }, index) => (
              <li
                id={listId + '-' + index}
                key={href}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => {
                  keyboardNavigation.current = false
                  setActiveIndex(index)
                }}
                onClick={() => navigate(href)}
                className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors', index === activeIndex && 'bg-muted')}
              >
                {href.startsWith('/places/')
                  ? <MapPin aria-hidden="true" className="size-4 shrink-0 text-primary-ink" />
                  : <Search aria-hidden="true" className="size-4 shrink-0 text-primary-ink" />}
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
