import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/admin/auth-edge'
import { createTimedSupabaseFetch } from '@/lib/supabase/fetch'

const AUTH_TIMEOUT_MS = 3500
const middlewareFetchWithTimeout = createTimedSupabaseFetch({
  authTimeoutMs: AUTH_TIMEOUT_MS,
  retryTransientReads: true,
  retryDelayMs: 200,
})

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // ── 1. Admin Console Route Protection ────────────────────────────────────
  if (pathname.startsWith('/admin')) {
    const adminCookie = request.cookies.get(ADMIN_COOKIE_NAME)?.value
    const { valid } = await verifyAdminSessionToken(adminCookie)

    // Dedicated admin login page
    if (pathname === '/admin/login') {
      if (valid) {
        return NextResponse.redirect(new URL('/admin/dashboard', request.url))
      }
      return NextResponse.next({ request })
    }

    // All other /admin routes require valid admin session
    if (!valid) {
      const loginUrl = new URL('/admin/login', request.url)
      if (pathname !== '/admin') {
        loginUrl.searchParams.set('redirectedFrom', pathname)
      }
      return NextResponse.redirect(loginUrl)
    }

    return NextResponse.next({ request })
  }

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
    if (isProtectedRoute) {
      const redirectUrl = new URL('/login', request.url)
      redirectUrl.searchParams.set('redirectedFrom', pathname)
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
    redirectUrl.searchParams.set('redirectedFrom', pathname)
    return NextResponse.redirect(redirectUrl)
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
