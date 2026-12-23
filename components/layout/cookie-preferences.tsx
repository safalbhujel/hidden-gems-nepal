'use client'

import { Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { Cookie } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ATTRIBUTION_KEY, CONSENT_COOKIE, readCampaign } from '@/lib/utils/campaign'

const preferenceEvent = 'hgn-cookie-preferences'
type Preference = 'necessary' | 'analytics'

function subscribe(callback: () => void) {
  window.addEventListener(preferenceEvent, callback)
  return () => window.removeEventListener(preferenceEvent, callback)
}

function readPreference() {
  const cookie = document.cookie.split('; ').find((entry) => entry.startsWith(`${CONSENT_COOKIE}=`))
  const value = cookie?.split('=')[1]
  return value === 'analytics' || value === 'necessary' ? value : null
}

function CampaignAttribution({ sendAnalytics }: { sendAnalytics: boolean }) {
  const pathname = usePathname()
  const params = useSearchParams()

  useEffect(() => {
    if (pathname.startsWith('/admin')) return
    const campaign = readCampaign((field) => params.get(field))
    if (Object.keys(campaign).length === 0) return

    const landing = JSON.stringify({ pathname, campaign })
    try {
      if (sessionStorage.getItem(ATTRIBUTION_KEY) === landing) return
      sessionStorage.setItem(ATTRIBUTION_KEY, landing)
    } catch {
      // A blocked storage preference does not affect navigation.
    }

    if (sendAnalytics) {
      void fetch('/api/campaign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ campaign }),
        keepalive: true,
      }).catch(() => {})
    }
  }, [pathname, params, sendAnalytics])

  return null
}

export function CookieSettingsButton() {
  return <button type="button" className="hover:text-primary-ink hover:underline" onClick={() => window.dispatchEvent(new Event('hgn-open-cookie-settings'))}>Cookie settings</button>
}

export function CookiePreferences({ sendAnalytics }: { sendAnalytics: boolean }) {
  const pathname = usePathname()
  const choice = useSyncExternalStore(subscribe, readPreference, () => undefined)
  const [settingsOpen, setSettingsOpen] = useState(false)

  useEffect(() => {
    const open = () => setSettingsOpen(true)
    window.addEventListener('hgn-open-cookie-settings', open)
    return () => window.removeEventListener('hgn-open-cookie-settings', open)
  }, [])

  if (pathname.startsWith('/admin')) return null

  function choose(next: Preference) {
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${CONSENT_COOKIE}=${next}; Path=/; Max-Age=15552000; SameSite=Lax${secure}`
    if (next === 'necessary') {
      try { sessionStorage.removeItem(ATTRIBUTION_KEY) } catch { /* Storage can be blocked. */ }
    }
    setSettingsOpen(false)
    window.dispatchEvent(new Event(preferenceEvent))
  }

  return (
    <>
      {(choice === null || settingsOpen) && (
        <aside className="site-cookie-banner" aria-label="Cookie preferences">
          <Cookie aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-ink" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">Cookie preferences</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Essential cookies support sign-in and remember your choices. Optional analytics measures visits from shared links.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => choose('necessary')}>Necessary only</Button>
              <Button type="button" size="sm" className="min-h-11" onClick={() => choose('analytics')}>Allow analytics</Button>
              {settingsOpen && choice && <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={() => setSettingsOpen(false)}>Close</Button>}
            </div>
          </div>
        </aside>
      )}
      {choice === 'analytics' && <Suspense fallback={null}><CampaignAttribution sendAnalytics={sendAnalytics} /></Suspense>}
    </>
  )
}
