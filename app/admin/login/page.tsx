// app/admin/login/page.tsx

'use client';

import { useActionState, use, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Lock, ArrowRight, AlertCircle, Info, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { loginAdminAction, type AdminAuthResult } from '@/lib/admin/auth-actions';

interface AdminLoginPageProps {
  searchParams: Promise<{ redirectedFrom?: string }>;
}

export default function AdminLoginPage({ searchParams }: AdminLoginPageProps) {
  const resolvedSearchParams = use(searchParams);
  const redirectedFrom = resolvedSearchParams.redirectedFrom || '/admin/dashboard';
  const [showPassword, setShowPassword] = useState(false);

  const [state, formAction, isPending] = useActionState<AdminAuthResult | null, FormData>(
    loginAdminAction,
    null
  );

  return (
    <div className="account-shell min-h-dvh">

      <div className="w-full max-w-[420px]">
        {/* ── Brand Logo Header ───────────────────────────────────────── */}
        <div className="mb-8 flex flex-col items-center text-center">
          <Link href="/" className="group mb-5 transition-transform duration-200 hover:scale-[1.02]">
            <Image
              src="/icons/HiddenGemsNepal_Affinity.svg"
              alt="HiddenGems Nepal"
              width={160}
              height={120}
              priority
              className="h-10 w-auto object-contain"
            />
          </Link>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground">
            Admin Authentication
          </h1>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Authorized personnel only. Please sign in to access the moderation console.
          </p>
        </div>

        {/* ── Login Card ──────────────────────────────────────────────── */}
        <div className="account-panel">
          {state?.error && (
            <div role="alert" className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/80 p-3.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <p className="leading-relaxed font-medium">{state.error}</p>
            </div>
          )}

          <form action={formAction} className="space-y-4.5">
            <input type="hidden" name="redirectedFrom" value={redirectedFrom} />

            <div>
              <label
                htmlFor="username"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-foreground"
              >
                Admin Identifier
              </label>
              <div className="relative">
                <input
                  id="username"
                  name="username"
                  type="text"
                  required
                  autoFocus
                  defaultValue="admin"
                  autoComplete="username"
                  className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm font-medium text-foreground placeholder:text-muted-foreground focus:border-ring focus:bg-background focus:outline-none focus:ring-2 focus:ring-ring/20 transition-[border-color,box-shadow]"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold uppercase tracking-wider text-foreground"
                >
                  Security Key / Password
                </label>
              </div>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  className="h-11 w-full rounded-xl border border-input bg-background ps-3.5 pe-12 text-sm font-medium text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
                <Button type="button" variant="ghost" size="icon" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-controls="password" className="absolute inset-y-0 end-0 size-11" onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </Button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={isPending}
              className="mt-2 h-11 w-full rounded-lg"
            >
              {isPending ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>Verifying Credentials...</span>
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Lock className="h-4 w-4" />
                  <span>Log In as Admin</span>
                  <ArrowRight className="h-4 w-4 ml-auto" />
                </span>
              )}
            </Button>
          </form>
        </div>

        {/* ── Back Link & Security Notice ─────────────────────────────── */}
        <div className="mt-6 flex flex-col items-center gap-3 text-center">
          <Link
            href="/"
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            ← Return to HiddenGems Nepal
          </Link>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Info className="h-3 w-3" />
            <span>All administrative access attempts are audited and IP logged.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
