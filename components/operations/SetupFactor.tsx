'use client'

import { useActionState } from 'react'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import { enrollAdminFactor, type VerificationState } from '@/lib/operations/sign-in'
import { FactorForm } from './FactorForm'

export function SetupFactor() {
  const [state, enroll, pending] = useActionState<VerificationState, FormData>(enrollAdminFactor, {})
  if (state.setup) {
    const { qr, secret, id } = state.setup
    return (
      <div className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          {qr ? 'Scan the QR code or enter the setup key in your authenticator app.' : 'Enter the setup key in your authenticator app.'}
        </p>
        {qr && (
          <Image src={qr} alt="Authenticator setup QR code" width={184} height={184} unoptimized className="justify-self-center rounded-lg bg-white p-2" />
        )}
        <code className="break-all rounded-lg border bg-muted p-3 text-center text-sm">{secret}</code>
        <FactorForm ids={[{ id, label: 'New authenticator' }]} />
      </div>
    )
  }
  return (
    <form action={enroll} className="grid gap-3">
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending} className="h-11 w-full">{pending ? 'Preparing…' : 'Set up an authenticator'}</Button>
    </form>
  )
}
