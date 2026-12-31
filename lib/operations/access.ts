import 'server-only'

import { cache } from 'react'
import { notFound, redirect } from 'next/navigation'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export type AdminDenial = 'sign-in' | 'membership' | 'mfa' | 'unavailable'
type Client = Awaited<ReturnType<typeof createSupabaseServerClient>>

export class AdminAccessError extends Error {
  readonly reason: AdminDenial

  constructor(reason: AdminDenial) {
    super('Access to the administration console was denied.')
    this.reason = reason
  }
}

export async function requireAdminMember(client?: Client) {
  const supabase = client ?? await createSupabaseServerClient()
  const { data, error } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (error || !userId) throw new AdminAccessError('sign-in')

  const membership = await supabase.rpc('ops_owner_member')
  if (membership.error) throw new AdminAccessError('unavailable')
  if (membership.data !== true) throw new AdminAccessError('membership')

  return { supabase, userId, claims: data.claims }
}

export async function requireAdmin(client?: Client) {
  const identity = await requireAdminMember(client)
  if (identity.claims.aal !== 'aal2') throw new AdminAccessError('mfa')

  const access = await identity.supabase.rpc('ops_admin_access')
  if (access.error) throw new AdminAccessError('unavailable')
  if (access.data !== true) throw new AdminAccessError('mfa')

  return identity
}

export const requireAdminPage = cache(async () => {
  try {
    return await requireAdmin()
  } catch (error) {
    if (error instanceof AdminAccessError && error.reason === 'mfa') redirect('/admin/verify')
    notFound()
  }
})
