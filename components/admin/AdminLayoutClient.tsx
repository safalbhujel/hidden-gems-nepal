'use client';

import { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { AdminTopBar } from './AdminTopBar';
import { AdminSidebar } from './AdminSidebar';
import { AdminCommandPalette } from './AdminCommandPalette';

interface AdminLayoutClientProps {
  pendingCount: number;
  children: React.ReactNode;
}

export function AdminLayoutClient({ pendingCount, children }: AdminLayoutClientProps) {
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isNavigationOpen, setIsNavigationOpen] = useState(false);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsNavigationOpen(false);
        if (!event.repeat) setIsCommandPaletteOpen((open) => !open);
      }
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  return (
    <Sheet open={isNavigationOpen} onOpenChange={setIsNavigationOpen}>
      <div className="flex min-h-dvh flex-col bg-background text-foreground">
        <AdminTopBar
          pendingCount={pendingCount}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          navigationTrigger={(
            <SheetTrigger render={<Button variant="ghost" size="icon" className="size-10 lg:hidden" />}>
              <Menu aria-hidden="true" className="size-5" />
              <span className="sr-only">Open admin navigation</span>
            </SheetTrigger>
          )}
        />
        <div className="flex flex-1">
          <div className="hidden lg:block">
            <AdminSidebar pendingCount={pendingCount} />
          </div>
          <div className="min-w-0 flex-1 px-3 py-6 sm:px-8 sm:py-8">
            <div className="mx-auto max-w-[1400px]">{children}</div>
          </div>
        </div>
      </div>

      <SheetContent side="left" className="overflow-y-auto overscroll-contain pt-5 data-[side=left]:w-[min(21rem,calc(100%_-_1rem))]">
        <SheetTitle className="px-5 pr-14 text-lg font-semibold">Admin navigation</SheetTitle>
        <AdminSidebar pendingCount={pendingCount} onNavigate={() => setIsNavigationOpen(false)} />
      </SheetContent>

      {isCommandPaletteOpen && <AdminCommandPalette isOpen onClose={() => setIsCommandPaletteOpen(false)} />}
    </Sheet>
  );
}
