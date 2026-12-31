// Node 22.18+. Exercise the real server actions, callback and Supabase SSR cookie
// adapter with synthetic identities. No network requests or project keys.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import { NextRequest, NextResponse } from 'next/server.js'
import { authDestination, localPath } from '../lib/security/redirect.ts'
import { siteOrigin } from '../lib/site-origin.ts'

const root = new URL('../', import.meta.url)
const alias = 'preview.example.test'
const cookies = () => NextResponse.next().cookies
const mockHeaders = `export const cookies = async () => globalThis.testCookies;
  export const headers = async () => new Headers({host: 'hiddengemsnepal.vercel.app'});`

registerHooks({
  resolve(name, context, resolve) {
    if (name === 'server-only' || name === 'next/headers') {
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(name === 'next/headers' ? mockHeaders : '') }
    }
    if (name.startsWith('@/')) return resolve(new URL(name.slice(2) + '.ts', root).href, context)
    if (name.startsWith('./') && context.parentURL?.endsWith('.ts')) return resolve(name + '.ts', context)
    if (['next/server', 'next/cache', 'next/navigation'].includes(name)) return resolve(name + '.js', context)
    return resolve(name, context)
  },
})

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://fixture.example.test',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
  SUPABASE_SECRET_KEY: 'test-only',
  NODE_ENV: 'production',
})

const { startGoogleSignIn } = await import('../app/(auth)/actions.ts')
const { GET } = await import('../app/auth/callback/route.ts')
const { proxy } = await import('../proxy.ts')
const { default: config } = await import('../next.config.ts')
const { sessionCookies, getServerUserProfile } = await import('../lib/supabase/server.ts')

const identity = id => ({
  id, email: id + '@example.test', identities: [{ provider: 'google', user_id: id }],
  user_metadata: { full_name: id, padding: 'x'.repeat(2600) }, app_metadata: { provider: 'google' },
})
const callback = query => GET(new Request(siteOrigin + '/auth/callback?' + query))
const sessions = () => sessionCookies(globalThis.testCookies)
let failure, logouts, profiles
beforeEach(t => {
  globalThis.testCookies = cookies()
  failure = null
  logouts = []
  profiles = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const request = new URL(url)
    assert.equal(request.hostname, 'fixture.example.test')
    assert.equal(init.cache, 'no-store')
    const id = new Headers(init.headers).get('authorization')?.split(' ').pop()
    switch (request.pathname) {
      case '/auth/v1/token': {
        const { auth_code, code_verifier } = JSON.parse(init.body)
        assert.ok(code_verifier)
        if (failure === 'exchange') return Response.json({ error: 'invalid_grant' }, { status: 400 })
        return Response.json({
          user: identity(auth_code), access_token: auth_code, refresh_token: 'fixture', expires_in: 3600, token_type: 'bearer',
        })
      }
      case '/auth/v1/user':
        return Response.json(identity(failure === 'mismatch' ? 'other' : id))
      case '/auth/v1/logout':
        logouts.push([id, request.searchParams.get('scope')])
        return new Response(null, { status: 204 })
      case '/rest/v1/rpc/ops_active_session':
        return Response.json(failure !== 'revoked')
      case '/rest/v1/profiles': {
        const username = request.searchParams.get('id').slice(3)
        profiles.push(username)
        return Response.json([{ username, full_name: username, profile_setup_completed_at: '2026-01-01' }])
      }
      default:
        assert.fail('Unexpected call to ' + request.pathname)
    }
  })
})

test('Google always asks for an account and uses the exact HTTPS callback', async () => {
  const { url } = await startGoogleSignIn('/profile?tab=saved')
  const params = new URL(url).searchParams
  assert.equal(params.get('provider'), 'google')
  assert.equal(params.get('prompt'), 'select_account')
  assert.equal(params.get('redirect_to'), 'https://hiddengemsnepal.vercel.app/auth/callback')
  assert.ok(params.get('code_challenge'))
  const cookie = globalThis.testCookies.get('hgn-google-return')
  assert.ok(cookie.httpOnly && cookie.secure && cookie.sameSite === 'lax')
  assert.equal(cookie.path, '/auth/callback')
  const response = await callback('code=asha')
  assert.equal(response.headers.get('location'), '/profile?tab=saved')
  assert.match(response.headers.get('cache-control'), /no-store/)
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
})

test('switching clears the previous session, including chunked cookies, before sign-in', async () => {
  await startGoogleSignIn('/')
  await callback('code=asha')
  assert.ok(sessions().length > 1)
  assert.equal((await getServerUserProfile()).id, 'asha')
  await startGoogleSignIn('/profile')
  assert.deepEqual(logouts, [['asha', 'local']])
  assert.equal(sessions().length, 0)
  assert.equal(await getServerUserProfile(), null)
  const response = await callback('code=bina')
  assert.equal(response.headers.get('location'), '/profile')
  assert.deepEqual(await getServerUserProfile(), { id: 'bina', username: 'bina', avatarUrl: null })
})

test('a session restored while the picker is open cannot silently replace the selection', async () => {
  await startGoogleSignIn('/')
  await callback('code=asha')
  const prior = sessions()
  await startGoogleSignIn('/profile')
  for (const cookie of prior) globalThis.testCookies.set(cookie)
  const response = await callback('code=bina')
  assert.match(response.headers.get('location'), /^\/login\?error=/)
  assert.equal(await getServerUserProfile(), null)
  assert.deepEqual(profiles, ['asha'])
})

test('an unsolicited callback cannot sign out the active session', async () => {
  await startGoogleSignIn('/')
  await callback('code=asha')
  const response = await callback('code=bina')
  assert.match(response.headers.get('location'), /^\/login\?error=/)
  assert.equal((await getServerUserProfile()).id, 'asha')
})

for (const reason of ['exchange', 'mismatch', 'revoked', 'cancelled', 'missing start']) {
  test('no profile or session on ' + reason, async () => {
    if (reason !== 'missing start') await startGoogleSignIn('/profile')
    failure = reason
    const response = await callback(reason === 'cancelled' ? 'error=access_denied' : 'code=bina')
    assert.match(response.headers.get('location'), /^\/login\?error=/)
    assert.equal(sessions().length, 0)
    assert.deepEqual(profiles, [])
  })
}

test('aliases redirect pages to the canonical host, never forwarding sign-in codes or POST bodies', async () => {
  const visit = (path, method = 'GET') => proxy(new NextRequest('https://' + alias + path, { method, headers: { host: alias } }))
  const page = await visit('/explore?sort=highest_rated')
  assert.equal(page.headers.get('location'), siteOrigin + '/explore?sort=highest_rated')
  const redirect = new URL((await visit('/auth/callback?code=fixture')).headers.get('location'))
  assert.equal(redirect.origin + redirect.pathname, siteOrigin + '/login')
  assert.equal(redirect.searchParams.has('code'), false)
  assert.equal((await visit('/login', 'POST')).status, 403)
})

test('return paths stay local and do not re-enter the sign-in flow', () => {
  for (const path of ['https://example.test', '//example.test', '/auth/callback', '/login', '/signup', '/choose-username']) {
    assert.equal(localPath(authDestination(path)), '/')
  }
  assert.equal(localPath(authDestination('/explore?view=map#places')), '/explore?view=map#places')
})

const visit = path => proxy(new NextRequest(siteOrigin + path, { headers: { host: new URL(siteOrigin).host } }))

test('anonymous visitors cannot enter private pages or the staff console', async () => {
  for (const path of ['/profile?tab=saved', '/submit', '/saved', '/choose-username']) {
    const response = await visit(path)
    const location = new URL(response.headers.get('location'))
    assert.equal(response.status, 307)
    assert.equal(location.origin + location.pathname, siteOrigin + '/login')
    assert.equal(location.searchParams.get('redirectedFrom'), path)
    assert.match(response.headers.get('cache-control'), /no-store/)
  }
  for (const path of ['/admin', '/admin/verify', '/admin/settings', '/admin/places/record']) {
    const response = await visit(path)
    assert.equal(response.status, 404)
    assert.match(response.headers.get('x-robots-tag'), /noindex/)
    assert.match(response.headers.get('cache-control'), /no-store/)
  }
})

test('public pages and auth routes get fresh script nonces and private caching', async () => {
  const nonces = new Set()
  for (const path of ['/', '/explore', '/places/sample', '/explorers/sample', '/faq', '/privacy', '/terms',
    '/settings', '/login', '/signup', '/auth/login', '/auth/callback', '/forgot-password', '/reset-password']) {
    const response = await visit(path)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('cache-control'), /private, no-store/)
    const csp = response.headers.get('content-security-policy')
    assert.match(csp, /frame-ancestors 'none'/)
    assert.match(csp, /object-src 'none'/)
    assert.match(csp, /form-action 'self'/)
    assert.doesNotMatch(csp, /'unsafe-eval'/)
    const nonce = /'nonce-([^']+)'/.exec(csp)?.[1]
    assert.ok(nonce && !nonces.has(nonce))
    nonces.add(nonce)
  }
})

test('security headers apply site-wide, including API routes and media', async () => {
  const rule = (await config.headers()).find(rule => rule.source === '/:path*')
  const fields = Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]))
  assert.equal(fields['X-Content-Type-Options'], 'nosniff')
  assert.equal(fields['X-Frame-Options'], 'DENY')
  assert.equal(fields['Strict-Transport-Security'], 'max-age=31536000')
  assert.ok(fields['Permissions-Policy'] && fields['Referrer-Policy'])
  assert.equal(config.productionBrowserSourceMaps, false)
  assert.equal(config.poweredByHeader, false)
})

test('production auth configuration allows just the canonical callback', () => {
  const file = readFileSync(new URL('supabase/config.toml', root), 'utf8')
  assert.ok(file.includes('site_url = "' + siteOrigin + '"'))
  const list = /additional_redirect_urls\s*=\s*\[([^\]]*)\]/.exec(file)[1]
  assert.deepEqual([...list.matchAll(/"([^"]+)"/g)].map(match => match[1]), [siteOrigin + '/auth/callback'])
})
