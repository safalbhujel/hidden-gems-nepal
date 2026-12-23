import { AppearanceSettings } from '@/components/layout/appearance-settings'
import { requireAdminPage } from '@/lib/operations/access'

export default async function AdminSettings() {
  const { supabase } = await requireAdminPage()
  const { data: closureRequests, error: closureError } = await supabase.from('account_closure_requests')
    .select('user_id, requested_at').order('requested_at').limit(50)
  return (
    <>
      <header className="ops-heading"><div><h1>Settings</h1><p>Customize your workspace.</p></div></header>
      <section aria-labelledby="admin-appearance" className="ops-panel ops-settings-panel">
        <h2 id="admin-appearance">Appearance</h2>
        <p>Choose Light or Dark for the console and the public site in this browser.</p>
        <AppearanceSettings />
      </section>
      <section aria-labelledby="admin-account-closure" className="ops-panel ops-settings-panel">
        <h2 id="admin-account-closure">Account closure requests</h2>
        <p>Review the oldest requests first. Use the account ID in Supabase to verify ownership and review the account before closing it.</p>
        {closureError ? <p role="alert">Could not load account closure requests.</p> : closureRequests?.length ? (
          <ul className="space-y-2">
            {closureRequests.map(({ user_id, requested_at }) => (
              <li key={user_id} className="rounded-lg border border-border p-3 text-sm">
                <code className="wrap-anywhere">{user_id}</code>
                <time className="block text-muted-foreground" dateTime={requested_at}>{new Date(requested_at).toLocaleString('en-NP', { timeZone: 'Asia/Kathmandu' })}</time>
              </li>
            ))}
          </ul>
        ) : <p>No pending requests.</p>}
      </section>
    </>
  )
}
