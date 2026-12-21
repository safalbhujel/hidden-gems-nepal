import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { AdminAccessError, requireAdmin, requireAdminMember } from '@/lib/operations/access'
import { createTimedSupabaseFetch } from '@/lib/supabase/fetch'

const AUTH_TIMEOUT_MS = 3500
const middlewareFetchWithTimeout = createTimedSupabaseFetch({
  authTimeoutMs: AUTH_TIMEOUT_MS,
  retryTransientReads: true,
  retryDelayMs: 200,
})

function adminResponse(response: NextResponse, authResponse?: NextResponse) {
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  authResponse?.cookies.getAll().forEach(({ name, value, ...options }) => response.cookies.set(name, value, options))
  return response
}

function adminNotFound() {
  return new NextResponse('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  const adminRoute = pathname === '/admin' || pathname.startsWith('/admin/')
  const adminVerification = pathname === '/admin/verify'
  if (pathname === '/admin/login' || pathname.startsWith('/admin/login/')) return adminResponse(adminNotFound())

  // ── 2. Protected Route & Fast-Path Cookie Check ──────────────────────────
  const protectedPaths = ['/profile', '/submit', '/saved']
  const isProtectedRoute = protectedPaths.some((path) =>
    pathname.startsWith(path)
  )

  const hasSupabaseCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith('sb-'))

  // Skip remote Supabase Auth round-trip when there is no session cookie at all
  if (!hasSupabaseCookie) {
    if (adminRoute) return adminResponse(adminNotFound())
    if (isProtectedRoute) {
      const redirectUrl = new URL('/login', request.url)
      redirectUrl.searchParams.set('redirectedFrom', pathname + request.nextUrl.search)
      return NextResponse.redirect(redirectUrl)
    }
    return NextResponse.next({ request })
  }

  // ── 3. Consumer Supabase Client Session Refresh (Timeout & Error Guarded) ─
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        fetch: middlewareFetchWithTimeout,
      },
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  if (adminRoute) {
    try {
      if (adminVerification) await requireAdminMember(supabase)
      else await requireAdmin(supabase)
      return adminResponse(response)
    } catch (error) {
      if (!adminVerification && error instanceof AdminAccessError && error.reason === 'mfa') {
        return adminResponse(NextResponse.redirect(new URL('/admin/verify', request.url)), response)
      }
      return adminResponse(adminNotFound(), response)
    }
  }

  let user = null
  try {
    const authRes = await Promise.race([
      supabase.auth.getUser(),
      new Promise<{ data: { user: null } }>((resolve) =>
        setTimeout(() => resolve({ data: { user: null } }), AUTH_TIMEOUT_MS)
      ),
    ])
    user = authRes.data?.user ?? null
  } catch (err) {
    console.warn('[middleware] Supabase auth check skipped cleanly:', err)
  }

  if (isProtectedRoute && !user) {
    const redirectUrl = new URL('/login', request.url)
    redirectUrl.searchParams.set('redirectedFrom', pathname + request.nextUrl.search)
    return NextResponse.redirect(redirectUrl)
  }

  return response
}

export const config = {
  matcher: ['/admin/:path*', '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
