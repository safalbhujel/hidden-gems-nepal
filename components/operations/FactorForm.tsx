'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { verifyAdminFactor, type VerificationState } from '@/lib/operations/sign-in'

const INITIAL: VerificationState = {}
const inputClass = 'h-11 w-full rounded-lg border bg-background px-3 text-base text-foreground'

export function FactorForm({ ids }: { ids: { id: string; label: string }[] }) {
  const [state, submit, pending] = useActionState(verifyAdminFactor, INITIAL)
  return (
    <form action={submit} className="grid gap-4">
      {ids.length > 1 ? (
        <label className="grid gap-1.5 text-sm font-semibold">Authenticator
          <select name="factor" className={inputClass}>{ids.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}</select>
        </label>
      ) : <input type="hidden" name="factor" value={ids[0]?.id} />}
      <label className="grid gap-1.5 text-sm font-semibold">Authenticator code
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required className={inputClass} />
      </label>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} className="h-11 w-full">{pending ? 'Verifying…' : 'Verify and continue'}</Button>
    </form>
  )
}
