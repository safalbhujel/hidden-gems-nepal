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

const { startGoogleSignIn, login, verifyEmailOtpAction } = await import('../app/(auth)/actions.ts')
const { GET } = await import('../app/auth/callback/route.ts')
const { proxy } = await import('../proxy.ts')
const { default: config } = await import('../next.config.ts')
const { sessionCookies, getServerUserProfile, getSafeServerUser } = await import('../lib/supabase/server.ts')

const identity = id => ({
  id, email: id + '@example.test', identities: [{ provider: 'google', user_id: id }],
  user_metadata: { full_name: id, padding: 'x'.repeat(2600) }, app_metadata: { provider: 'google' },
})
const callback = query => GET(new Request(siteOrigin + '/auth/callback?' + query))
const sessions = () => sessionCookies(globalThis.testCookies)
function token(id, version = 1) {
  const user = identity(id)
  // A refresh can shrink the initial multi-cookie provider response.
  if (version > 1) delete user.user_metadata.padding
  return Response.json({
    user, access_token: id + ':' + version, refresh_token: id + '-refresh-' + version,
    expires_in: 3600, token_type: 'bearer',
  })
}
let failure, logouts, profiles, refreshes
beforeEach(t => {
  globalThis.testCookies = cookies()
  failure = null
  logouts = []
  profiles = []
  refreshes = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const request = new URL(url)
    assert.equal(request.hostname, 'fixture.example.test')
    assert.equal(init.cache, 'no-store')
    const id = new Headers(init.headers).get('authorization')?.split(' ').pop().split(':')[0]
    switch (request.pathname) {
      case '/auth/v1/token': {
        const grant = request.searchParams.get('grant_type')
        if (grant === 'password') return token(JSON.parse(init.body).email.split('@')[0])
        if (grant === 'refresh_token') {
          const { refresh_token } = JSON.parse(init.body)
          refreshes.push(refresh_token)
          if (failure === 'expired') return Response.json({ error_code: 'refresh_token_not_found' }, { status: 400 })
          const [account, version] = refresh_token.split('-refresh-')
          return token(account, Number(version) + 1)
        }
        const { auth_code, code_verifier } = JSON.parse(init.body)
        assert.ok(code_verifier)
        if (failure === 'exchange') return Response.json({ error: 'invalid_grant' }, { status: 400 })
        return token(auth_code)
      }
      case '/auth/v1/verify':
        return token(JSON.parse(init.body).email.split('@')[0])
      case '/auth/v1/user':
        if (failure === 'offline') return Response.json({ error: 'unavailable' }, { status: 500 })
        return Response.json(identity(failure === 'mismatch' ? 'other' : id))
      case '/auth/v1/logout':
        logouts.push([id, request.searchParams.get('scope')])
        return new Response(null, { status: 204 })
      case '/rest/v1/rpc/ops_take_attempt':
        return Response.json(true)
      case '/rest/v1/rpc/ops_active_session':
        if (failure === 'database') return Response.json({ message: 'unavailable' }, { status: 429 })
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

function visitProfile() {
  const request = new NextRequest(siteOrigin + '/profile', { headers: { host: new URL(siteOrigin).host } })
  for (const { name, value } of sessions()) request.cookies.set(name, value)
  return proxy(request)
}

for (const method of ['Google', 'password', 'email code']) {
  test(method + ' sessions survive a browser restart and rotate on subsequent visits', async t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
    if (method === 'Google') {
      await startGoogleSignIn('/profile')
      await callback('code=asha')
    } else {
      const form = new FormData()
      form.set('email', 'asha@example.test')
      form.set('password', 'test-only')
      form.set('token', '123456')
      const result = await (method === 'password' ? login(form) : verifyEmailOtpAction(form))
      assert.equal(result.destination, '/')
    }
    const saved = sessions()
    assert.ok(saved.length > 1)
    globalThis.testCookies = cookies()
    for (const cookie of saved) {
      assert.ok(cookie.maxAge > 86400 && cookie.secure && cookie.sameSite === 'lax')
      assert.equal(cookie.path, '/')
      assert.equal(cookie.domain, undefined)
      globalThis.testCookies.set(cookie)
    }
    assert.equal((await visitProfile()).status, 200)
    assert.deepEqual(refreshes, [])

    for (let version = 1; version <= 2; version++) {
      t.mock.timers.tick(2 * 3600 * 1000)
      const response = await visitProfile()
      assert.equal(response.status, 200)
      assert.match(response.headers.get('cache-control'), /no-store/)
      const forwarded = new NextRequest(siteOrigin, { headers: { cookie: response.headers.get('x-middleware-request-cookie') } })
      for (const cookie of response.cookies.getAll()) {
        assert.ok(cookie.secure)
        if (cookie.maxAge === 0) {
          assert.equal(forwarded.cookies.has(cookie.name), false)
          globalThis.testCookies.delete(cookie.name)
        } else {
          assert.ok(cookie.maxAge > 86400)
          globalThis.testCookies.set(cookie)
        }
      }
      assert.equal(sessions().length, 1)
      for (const { name, value } of sessions()) assert.equal(forwarded.cookies.get(name)?.value, value)
      assert.equal((await getServerUserProfile()).id, 'asha')
      assert.equal(refreshes.length, version)
      assert.equal(refreshes.at(-1), 'asha-refresh-' + version)
    }
    assert.deepEqual(logouts, [])
  })
}

test('an unavailable session check withholds account data and recovers without another login', async () => {
  await startGoogleSignIn('/profile')
  await callback('code=asha')
  const saved = sessions()
  for (const reason of ['offline', 'database']) {
    failure = reason
    const response = await visitProfile()
    assert.equal(response.headers.get('location'), null)
    assert.deepEqual(response.cookies.getAll(), [])
    const { user, unavailable } = await getSafeServerUser()
    assert.equal(user, null)
    assert.equal(unavailable, true)
    assert.deepEqual(sessions(), saved)
  }
  failure = null
  assert.equal((await getServerUserProfile()).id, 'asha')
  failure = 'revoked'
  const { user, unavailable } = await getSafeServerUser()
  assert.equal(user, null)
  assert.equal(unavailable, false)
})

test('a rejected refresh expires every cookie chunk and returns to login', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  await startGoogleSignIn('/profile')
  await callback('code=asha')
  t.mock.timers.tick(2 * 3600 * 1000)
  failure = 'expired'
  // Supabase warns on the expected rejection during session initialization.
  const warn = t.mock.method(console, 'warn', () => {})
  const response = await visitProfile()
  for (const call of warn.mock.calls) assert.equal(call.arguments[0].code, 'refresh_token_not_found')
  assert.equal(new URL(response.headers.get('location')).pathname, '/login')
  assert.ok(sessions().length > 1)
  for (const { name } of sessions()) assert.equal(response.cookies.get(name)?.maxAge, 0)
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
