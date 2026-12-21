'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Popover } from '@base-ui/react/popover'
import { ArrowUp, Mail, MessageCircle, Phone } from 'lucide-react'
import { contact } from '@/lib/constants/contact'

export function ScrollProgress() {
  const bar = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const page = document.documentElement
    function update() {
      const available = page.scrollHeight - page.clientHeight
      const ratio = available > 0 ? window.scrollY / available : 0
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, Math.max(0, ratio))})`
    }
    const observer = new ResizeObserver(update)
    observer.observe(document.body)
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  return <span ref={bar} aria-hidden="true" className="site-scroll-progress" />
}

export function SiteUtilities() {
  const pathname = usePathname()
  const [pastTop, setPastTop] = useState(false)

  useEffect(() => {
    function update() { setPastTop(window.scrollY > 560) }
    window.addEventListener('scroll', update, { passive: true })
    const frame = window.requestAnimationFrame(update)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update)
    }
  }, [])

  if (pathname.startsWith('/admin')) return null

  return (
    <div className="site-utilities">
      {pastTop && (
        <button type="button" className="site-utility-button" title="Back to top" aria-label="Back to top" onClick={() => {
          document.getElementById('main-content')?.focus({ preventScroll: true })
          window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
        }}><ArrowUp aria-hidden="true" className="size-5" /></button>
      )}
      <Popover.Root>
        <Popover.Trigger className="site-utility-button site-contact-trigger" title="Contact us" aria-label="Contact us">
          <MessageCircle aria-hidden="true" className="size-5" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="top" align="end" sideOffset={12} collisionPadding={12} className="z-45">
            <Popover.Popup className="nav-surface site-contact-panel p-3">
              <Popover.Title className="px-2 pt-1 pb-2 text-sm font-semibold">Contact HiddenGems Nepal</Popover.Title>
              <a href={contact.mailto} className="nav-menu-item wrap-anywhere"><Mail aria-hidden="true" className="size-4 shrink-0" /> {contact.email}</a>
              <a href={contact.tel} className="nav-menu-item"><Phone aria-hidden="true" className="size-4 shrink-0" /> {contact.phone}</a>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}
