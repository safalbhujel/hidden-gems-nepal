import type { NextRequest } from 'next/server'
import { CONSENT_COOKIE, readCampaign } from '@/lib/utils/campaign'

export async function POST(request: NextRequest) {
  const measurementId = process.env.GA_MEASUREMENT_ID
  const apiSecret = process.env.GA_API_SECRET
  if (!measurementId || !apiSecret) return new Response(null, { status: 204 })
  if (request.headers.get('sec-fetch-site') !== 'same-origin' || request.cookies.get(CONSENT_COOKIE)?.value !== 'analytics') {
    return new Response(null, { status: 403 })
  }

  const raw = await request.text()
  if (raw.length > 1536) return new Response(null, { status: 413 })
  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return new Response(null, { status: 400 })
  }
  const fields = payload && typeof payload === 'object' && 'campaign' in payload ? payload.campaign : null
  if (!fields || typeof fields !== 'object') return new Response(null, { status: 400 })

  const campaign = readCampaign((field) => (fields as Record<string, unknown>)[field])
  if (Object.keys(campaign).length === 0) return new Response(null, { status: 400 })

  const endpoint = new URL('https://www.google-analytics.com/mp/collect')
  endpoint.searchParams.set('measurement_id', measurementId)
  endpoint.searchParams.set('api_secret', apiSecret)
  const sent = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: crypto.randomUUID(),
      events: [{ name: 'utm_landing', params: campaign }],
    }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => null)
  return new Response(null, { status: sent?.ok ? 204 : 502 })
}
