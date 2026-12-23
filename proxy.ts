import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { AdminAccessError, requireAdmin, requireAdminMember } from '@/lib/operations/access'
import { contentSecurityPolicy } from '@/lib/security/csp'
import { createTimedSupabaseFetch } from '@/lib/supabase/fetch'
import { getSupabasePublicConfig, supabaseCookieOptions } from '@/lib/supabase/public-config'

const authFetch = createTimedSupabaseFetch({ authTimeoutMs: 3500, retryTransientReads: true })
const privateHeaders = { 'Cache-Control': 'private, no-store' }

function copyCookies(response: NextResponse, source?: NextResponse) {
  source?.cookies.getAll().forEach(({ name, value, ...options }) => response.cookies.set(name, value, options))
  return response
}

function adminNotFound(authResponse?: NextResponse) {
  return copyCookies(new NextResponse('Not Found', {
    status: 404,
    headers: { ...privateHeaders, 'X-Robots-Tag': 'noindex, nofollow', 'Content-Type': 'text/plain; charset=utf-8' },
  }), authResponse)
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  const adminRoute = pathname === '/admin' || pathname.startsWith('/admin/')
  const adminVerification = pathname === '/admin/verify'
  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/')) return adminNotFound()

  const protectedRoute = ['/profile', '/submit', '/saved', '/choose-username'].some((path) =>
    pathname === path || pathname.startsWith(`${path}/`))
  const loginRedirect = () => {
    const url = new URL('/login', request.url)
    url.searchParams.set('redirectedFrom', pathname + request.nextUrl.search)
    return NextResponse.redirect(url, { headers: privateHeaders })
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const csp = contentSecurityPolicy(nonce)
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('content-security-policy', csp)
  const nextResponse = () => {
    const response = NextResponse.next({ request: { headers: requestHeaders } })
    response.headers.set('Content-Security-Policy', csp)
    response.headers.set('Cache-Control', privateHeaders['Cache-Control'])
    return response
  }

  if (!request.cookies.getAll().some(({ name }) => name.startsWith('sb-'))) {
    if (adminRoute) return adminNotFound()
    return protectedRoute ? loginRedirect() : nextResponse()
  }

  let response = nextResponse()
  const { url, key } = getSupabasePublicConfig()
  const supabase = createServerClient(url, key, {
    cookieOptions: supabaseCookieOptions,
    global: { fetch: authFetch },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value)
        requestHeaders.set('cookie', request.cookies.toString())
        response = nextResponse()
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options)
      },
    },
  })

  if (adminRoute) {
    try {
      if (adminVerification) await requireAdminMember(supabase)
      else await requireAdmin(supabase)
      response.headers.set('X-Robots-Tag', 'noindex, nofollow')
      return response
    } catch (error) {
      if (!adminVerification && error instanceof AdminAccessError && error.reason === 'mfa') {
        const verify = NextResponse.redirect(new URL('/admin/verify', request.url), {
          headers: { ...privateHeaders, 'X-Robots-Tag': 'noindex, nofollow' },
        })
        return copyCookies(verify, response)
      }
      return adminNotFound(response)
    }
  }

  const user = await supabase.auth.getUser().then(({ data }) => data.user, () => null)
  return protectedRoute && !user ? copyCookies(loginRedirect(), response) : response
}

export const config = {
  matcher: ['/admin/:path*', '/((?!api/|_next/static|_next/image|favicon.ico|avatars/|icons/|hero/|maps/).*)'],
}
