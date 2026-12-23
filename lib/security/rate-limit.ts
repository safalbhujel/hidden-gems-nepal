import 'server-only'

import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import { headers } from 'next/headers'
import { createSupabaseAdminClient, getSupabaseServerKey } from '@/lib/supabase/admin'

type Scope = 'login-account' | 'login-network' | 'email-send' | 'email-verify' | 'auth-network' |
  'profile-write' | 'place-submit' | 'place-write' | 'campaign' | 'suggestions' | 'featured-photos' | 'media'

function networkIdentity(requestHeaders: Pick<Headers, 'get'>) {
  const trustedHeader = process.env.VERCEL === '1' ? 'x-vercel-forwarded-for' : process.env.TRUSTED_CLIENT_IP_HEADER
  const ip = trustedHeader && /^[a-z0-9-]+$/i.test(trustedHeader) ? requestHeaders.get(trustedHeader)?.trim() : undefined
  if (!ip || !isIP(ip)) return 'shared-network'
  // URL normalizes alternate spellings of the same IPv6 address.
  return isIP(ip) === 6 ? new URL(`http://[${ip}]`).hostname : ip
}

async function takeAttempt(scope: Scope, subject: string) {
  try {
    const identity = createHmac('sha256', getSupabaseServerKey()).update(subject).digest('hex')
    const { data, error } = await createSupabaseAdminClient().rpc('ops_take_attempt', { p_scope: scope, p_subject: identity })
    if (!error) return data === true ? 'allowed' : 'limited'
  } catch {
    // Deny requests when the shared limiter is unavailable.
  }
  return 'unavailable'
}

export async function allowAuthAttempt(scope: 'login-account' | 'email-send' | 'email-verify', email: string) {
  const networkScope = scope === 'login-account' ? 'login-network' : 'auth-network'
  const network = networkIdentity(await headers())
  return await takeAttempt(networkScope, network) === 'allowed' && await takeAttempt(scope, email) === 'allowed'
}

export async function allowUserWrite(scope: 'profile-write' | 'place-submit' | 'place-write', userId: string) {
  return await takeAttempt(scope, userId) === 'allowed'
}

export async function limitPublicRequest(scope: 'campaign' | 'suggestions' | 'featured-photos' | 'media', request: Request) {
  const result = await takeAttempt(scope, networkIdentity(request.headers))
  if (result === 'allowed') return null
  return new Response(null, {
    status: result === 'limited' ? 429 : 503,
    headers: { 'Cache-Control': 'no-store', 'Retry-After': result === 'limited' ? '60' : '5' },
  })
}
