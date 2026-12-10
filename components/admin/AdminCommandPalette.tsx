// components/admin/AdminCommandPalette.tsx

'use client';

import { useId, useRef, useState } from 'react';
import { Dialog } from '@base-ui/react/dialog';
import { useRouter } from 'next/navigation';
import {
  Search,
  LayoutDashboard,
  MapPin,
  Clock,
  Tag,
  Map,
  MessageSquare,
  Star,
  Settings,
  ExternalLink,
  X,
  ArrowRight,
} from 'lucide-react';

interface AdminCommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

const QUICK_ROUTES = [
  { label: 'Admin Dashboard', href: '/admin/dashboard', icon: LayoutDashboard, category: 'Navigation' },
  { label: 'All Destinations & Gems', href: '/admin/gems', icon: MapPin, category: 'Navigation' },
  { label: 'Pending Approvals Queue', href: '/admin/pending', icon: Clock, category: 'Navigation' },
  { label: 'Categories Management', href: '/admin/categories', icon: Tag, category: 'Navigation' },
  { label: '77 Districts & Provinces', href: '/admin/districts', icon: Map, category: 'Navigation' },
  { label: 'Review Moderation', href: '/admin/reviews', icon: MessageSquare, category: 'Navigation' },
  { label: 'Featured Spotlight Manager', href: '/admin/featured', icon: Star, category: 'Navigation' },
  { label: 'Platform Settings', href: '/admin/settings', icon: Settings, category: 'Navigation' },
  { label: 'Public Interactive Map', href: '/explore?view=map', icon: ExternalLink, category: 'Live Site' },
];

export function AdminCommandPalette({ isOpen, onClose }: AdminCommandPaletteProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const filtered = QUICK_ROUTES.filter(({ label }) => label.toLowerCase().includes(query.trim().toLowerCase()));

  function select(href: string) {
    router.push(href);
    onClose();
  }

  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-60 bg-black/50" />
        <Dialog.Popup initialFocus={inputRef} className="fixed top-[min(12vh,6rem)] left-1/2 z-60 w-[min(36rem,calc(100%-2rem))] -translate-x-1/2 overflow-hidden rounded-xl border bg-popover shadow-xl">
          <Dialog.Title className="sr-only">Search admin pages</Dialog.Title>
          <div className="flex items-center gap-3 border-b px-4 py-3">
            <Search aria-hidden="true" className="size-4 shrink-0 text-primary" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              role="combobox"
              aria-label="Search admin pages"
              aria-autocomplete="list"
              aria-expanded={filtered.length > 0}
              aria-controls={filtered.length > 0 ? listId : undefined}
              aria-activedescendant={filtered[selectedIndex] ? listId + '-' + selectedIndex : undefined}
              placeholder="Search admin pages…"
              className="h-10 min-w-0 flex-1 rounded-lg bg-background px-3 text-base text-foreground placeholder:text-muted-foreground"
              onChange={(event) => { setQuery(event.target.value); setSelectedIndex(0); }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || !filtered.length) return;
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  const direction = event.key === 'ArrowDown' ? 1 : -1;
                  setSelectedIndex((index) => (index + direction + filtered.length) % filtered.length);
                } else if (event.key === 'Enter' && filtered[selectedIndex]) {
                  event.preventDefault();
                  select(filtered[selectedIndex].href);
                }
              }}
            />
            <Dialog.Close aria-label="Close search" className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-muted">
              <X aria-hidden="true" className="size-4" />
            </Dialog.Close>
          </div>

          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">No matching admin pages.</p>
          ) : (
            <ul id={listId} role="listbox" aria-label="Admin pages" className="max-h-[min(22rem,60dvh)] overflow-y-auto p-2">
              {filtered.map(({ href, label, icon: Icon }, index) => (
                <li
                  key={href}
                  id={listId + '-' + index}
                  role="option"
                  aria-selected={selectedIndex === index}
                  onMouseEnter={() => setSelectedIndex(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => select(href)}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium aria-selected:bg-muted"
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  <span className="flex-1">{label}</span>
                  <ArrowRight aria-hidden="true" className="size-4 text-muted-foreground" />
                </li>
              ))}
            </ul>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
