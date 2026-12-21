'use server'

import { createHash } from 'node:crypto'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { requireAdmin, requireAdminMember } from '@/lib/operations/access'

export type VerificationState = { error?: string; setup?: { id: string; qr?: string; secret: string } }
const challenge = z.object({ factor: z.uuid(), code: z.string().trim().regex(/^\d{6}$/) })
const factorName = 'HiddenGems Nepal operations'
const svgDataPrefix = 'data:image/svg+xml;utf-8,'

async function takeAttempt(scope: 'mfa' | 'enroll', subject: string) {
  const identity = createHash('sha256').update(subject).digest('hex')
  const { data, error } = await createSupabaseAdminClient().rpc('ops_take_attempt', { p_scope: scope, p_subject: identity })
  return !error && data === true
}

export async function enrollAdminFactor(): Promise<VerificationState> {
  try {
    const { supabase, userId } = await requireAdminMember()
    if (!await takeAttempt('enroll', userId)) return { error: 'Try setting up your authenticator later.' }
    const factors = await supabase.auth.mfa.listFactors()
    if (factors.error) return { error: 'Authenticators could not be loaded. Try again.' }
    if (factors.data.totp.length) return { error: 'Verify your existing authenticator.' }
    for (const factor of factors.data.all.filter((factor) => factor.factor_type === 'totp' && factor.status === 'unverified' && factor.friendly_name === factorName)) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id })
      if (error) return { error: 'The authenticator setup could not be restarted.' }
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: factorName, issuer: 'HiddenGems Nepal' })
    if (error || !data) return { error: 'Authenticator setup is currently unavailable.' }
    const rawQr = data.totp.qr_code
    // A multiline SVG can contain whitespace and URL delimiters that break an image URL.
    const svg = rawQr?.startsWith(svgDataPrefix) ? rawQr.slice(svgDataPrefix.length).trim() : undefined
    const qr = svg ? `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}` : undefined
    return { setup: { id: data.id, qr, secret: data.totp.secret } }
  } catch {
    return { error: 'Authenticator setup could not be completed.' }
  }
}

export async function verifyAdminFactor(_previous: VerificationState, form: FormData): Promise<VerificationState> {
  try {
    const { supabase, userId } = await requireAdminMember()
    const values = challenge.safeParse({ factor: form.get('factor'), code: form.get('code') })
    if (!values.success) return { error: 'Enter the six-digit authenticator code.' }
    if (!await takeAttempt('mfa', userId)) return { error: 'Verification is temporarily limited. Try again later.' }
    const factors = await supabase.auth.mfa.listFactors()
    if (factors.error || !factors.data.all.some((factor) => factor.factor_type === 'totp' && factor.id === values.data.factor)) {
      return { error: 'Choose a valid authenticator.' }
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: values.data.factor, code: values.data.code })
    if (error) return { error: 'That code could not be verified. Try the current code.' }
    await requireAdmin(supabase)
  } catch {
    return { error: 'Admin verification could not be completed.' }
  }
  redirect('/admin')
}

export async function signOutAdmin() {
  const { supabase } = await requireAdmin()
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/login')
}
