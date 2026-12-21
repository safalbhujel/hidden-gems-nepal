'use client'

import { useEffect, useRef, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Search, X } from 'lucide-react'
import { SmartSearchBar } from '@/components/search/SmartSearchBar'

export function SiteSearch() {
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.isComposing || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      if (document.querySelector('[aria-modal="true"]')) return
      event.preventDefault()
      event.stopPropagation()
      setOpen(true)
    }
    window.addEventListener('keydown', handleShortcut, true)
    return () => window.removeEventListener('keydown', handleShortcut, true)
  }, [])

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="nav-tool nav-search-trigger" aria-label="Search the site" title="Search (Ctrl or Command + K)">
        <Search aria-hidden="true" className="size-4" />
        <span className="hidden xl:inline">Search</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="site-dialog-backdrop" />
        <Dialog.Popup className="nav-surface site-search-popup" initialFocus={input}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <Dialog.Title className="text-lg font-semibold tracking-tight">Search HiddenGems Nepal</Dialog.Title>
            <Dialog.Close className="nav-tool" aria-label="Close search"><X aria-hidden="true" className="size-4" /></Dialog.Close>
          </div>
          <SmartSearchBar inputRef={input} onNavigate={() => setOpen(false)} includeSitePages placeholder="Search places and pages…" className="search-in-dialog" />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
