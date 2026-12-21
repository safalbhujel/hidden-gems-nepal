'use client'

import { useEffect, useRef, useState } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Menu } from '@base-ui/react/menu'
import { Check, Monitor, Moon, Search, Sun, X } from 'lucide-react'
import { useTheme } from 'next-themes'
import { SmartSearchBar } from '@/components/search/SmartSearchBar'

const themes = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

export function ThemeControl({ showLabel = false }: { showLabel?: boolean }) {
  const { theme, setTheme } = useTheme()

  return (
    <Menu.Root>
      <Menu.Trigger className="nav-tool" aria-label="Color theme" title="Color theme">
        <Sun aria-hidden="true" className="size-4 dark:hidden" />
        <Moon aria-hidden="true" className="hidden size-4 dark:block" />
        {showLabel && <span>Color theme</span>}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" className="z-65">
          <Menu.Popup className="nav-surface min-w-36 p-1.5">
            {themes.map(({ value, label, icon: Icon }) => (
              <Menu.Item key={value} onClick={() => setTheme(value)} className="nav-menu-item">
                <Icon aria-hidden="true" className="size-4" /> {label}
                {theme === value && <><Check aria-hidden="true" className="ml-auto size-4 text-primary-ink" /><span className="sr-only">Selected</span></>}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}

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
