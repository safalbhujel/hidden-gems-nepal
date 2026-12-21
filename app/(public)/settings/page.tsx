import type { Metadata } from 'next'
import { AppearanceSettings } from '@/components/layout/appearance-settings'
import { DiscoverySettings } from '@/components/layout/discovery-settings'

export const metadata: Metadata = { title: 'Settings' }

export default function SiteSettings() {
  return (
    <div className="site-shell max-w-3xl py-12 sm:py-16">
      <h1 className="trail-heading">Settings</h1>
      <section aria-labelledby="site-appearance" className="mt-8 rounded-2xl border bg-card p-5 sm:p-7">
        <h2 id="site-appearance" className="text-xl font-semibold tracking-tight">Appearance</h2>
        <p className="mb-5 mt-1 text-sm text-muted-foreground">Choose how HiddenGems Nepal looks in this browser.</p>
        <AppearanceSettings />
      </section>
      <DiscoverySettings />
    </div>
  )
}
