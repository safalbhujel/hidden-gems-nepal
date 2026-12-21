import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { FactorForm } from '@/components/operations/FactorForm'
import { SetupFactor } from '@/components/operations/SetupFactor'
import { AdminAccessError, requireAdmin, requireAdminMember } from '@/lib/operations/access'

export default async function AdminVerify() {
  const { supabase, claims } = await requireAdminMember().catch(() => notFound())
  if (claims.aal === 'aal2') {
    const verified = await requireAdmin(supabase).then(() => true, (error) => {
      if (error instanceof AdminAccessError && error.reason === 'mfa') return false
      notFound()
    })
    if (verified) redirect('/admin')
  }

  const { data, error } = await supabase.auth.mfa.listFactors()
  return <div className="ops-auth">
    <section className="ops-auth-card">
      <ShieldCheck aria-hidden="true" size={25} className="ops-accent" />
      <h1>Verify admin access</h1>
      <p>Use a code from your authenticator app to open the console.</p>
      {error ? <p role="alert">Authenticators could not be loaded. Refresh to try again.</p> : data.totp.length ? (
        <FactorForm ids={data.totp.map((factor, index) => ({ id: factor.id, label: factor.friendly_name || `Authenticator ${index + 1}` }))} />
      ) : <SetupFactor />}
      <Link href="/profile" className="ops-link">Back to your profile</Link>
    </section>
  </div>
}
