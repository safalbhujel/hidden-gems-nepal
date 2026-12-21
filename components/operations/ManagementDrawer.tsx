'use client'

import { ArrowRight, Plus } from 'lucide-react'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'

export function ManagementDrawer({ title, create, children }: { title: string; create?: boolean; children: React.ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger className={create ? 'ops-button' : 'ops-button ops-secondary ops-manage'}>
        {create ? <><Plus size={16} aria-hidden="true" /> Add record</> : <>Manage<span className="sr-only"> {title}</span><ArrowRight size={14} aria-hidden="true" /></>}
      </SheetTrigger>
      <SheetContent className="ops-drawer ops-management-drawer">
        <header className="ops-drawer-heading"><SheetTitle>{title}</SheetTitle></header>
        <div className="ops-drawer-scroll">{children}</div>
      </SheetContent>
    </Sheet>
  )
}
