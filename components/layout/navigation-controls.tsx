'use client'

import { useEffect, useRef, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Search, X } from 'lucide-react'
import { LayoutGroup, motion } from 'motion/react'
import { SmartSearchBar } from '@/components/search/SmartSearchBar'
import { usePrefersReducedMotion } from '@/lib/site-preferences'

export function SiteSearch() {
  const [open, setOpen] = useState(false)
  const [pointerOpen, setPointerOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const reducedMotion = usePrefersReducedMotion()
  const morph = pointerOpen && !reducedMotion

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.isComposing || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      if (document.querySelector('[aria-modal="true"]')) return
      event.preventDefault()
      event.stopPropagation()
      setPointerOpen(false)
      setOpen(true)
    }
    window.addEventListener('keydown', handleShortcut, true)
    return () => window.removeEventListener('keydown', handleShortcut, true)
  }, [])

  return (
    <LayoutGroup>
      <Dialog.Root open={open} onOpenChange={(next, { event, reason }) => {
        if (next) setPointerOpen(reason === 'trigger-press' && event instanceof MouseEvent && event.detail > 0)
        setOpen(next)
      }}>
        <Dialog.Trigger className="nav-tool nav-search-trigger" aria-label="Search the site" title="Search (Ctrl or Command + K)">
          <motion.span aria-hidden="true" className="nav-search-surface" layoutId={reducedMotion ? undefined : 'search-surface'} style={{ borderRadius: 11 }} />
          <Search aria-hidden="true" className="relative size-4" />
          <span className="relative hidden xl:inline">Search</span>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Backdrop className="site-dialog-backdrop" data-instant={!morph || undefined} />
          <Dialog.Popup className="site-search-popup" data-morph={morph || undefined} initialFocus={input}>
            <motion.div
              aria-hidden="true"
              className="site-search-surface"
              layoutId={morph ? 'search-surface' : undefined}
              style={{ borderRadius: 18 }}
              transition={{ layout: { duration: 0.25, ease: [0.23, 1, 0.32, 1] } }}
            />
            <div className="site-search-content">
              <div className="mb-3 flex items-center justify-between gap-3">
                <Dialog.Title className="text-lg font-semibold tracking-tight">Search HiddenGems Nepal</Dialog.Title>
                <Dialog.Close className="nav-tool" aria-label="Close search"><X aria-hidden="true" className="size-5" /></Dialog.Close>
              </div>
              <SmartSearchBar inputRef={input} onNavigate={() => setOpen(false)} includeSitePages placeholder="Search places and pages…" className="search-in-dialog" />
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </LayoutGroup>
  )
}
