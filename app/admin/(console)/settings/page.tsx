import { AppearanceSettings } from '@/components/layout/appearance-settings'
import { requireAdminPage } from '@/lib/operations/access'

export default async function AdminSettings() {
  await requireAdminPage()
  return (
    <>
      <header className="ops-heading"><div><h1>Settings</h1><p>Customize your workspace.</p></div></header>
      <section aria-labelledby="admin-appearance" className="ops-panel ops-settings-panel">
        <h2 id="admin-appearance">Appearance</h2>
        <p>Choose Light or Dark for the console and the public site in this browser.</p>
        <AppearanceSettings />
      </section>
    </>
  )
}
