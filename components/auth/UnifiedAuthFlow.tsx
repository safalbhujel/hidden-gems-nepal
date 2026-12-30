'use client';

import { useState, useTransition, useId, useRef, type ComponentProps, type FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Mail,
  ArrowRight,
  Loader2,
  AlertCircle,
  Lock,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { GoogleIcon } from '@/components/icons/GoogleIcon';
import { EmailCodeDialog, type EmailCodeChallenge } from '@/components/auth/EmailCodeDialog';
import { PasswordVisibilityToggle } from '@/components/auth/PasswordVisibilityToggle';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { profileNameMaxLength } from '@/lib/profile-identity';
import {
  login,
  sendLoginOtpAction,
  sendSignupOtpAction,
} from '@/app/(auth)/actions';
import { authDestination, localPath } from '@/lib/security/redirect';
import { passwordHint, validateNewPassword } from '@/lib/security/password';
import { legal } from '@/lib/constants/legal';

export type AuthMode = 'login' | 'signup';

const authModes = [
  { value: 'login', label: 'Sign in' },
  { value: 'signup', label: 'Sign up' },
] as const;

function AccountLegalNotice({ id, googleSignIn = false }: { id: string; googleSignIn?: boolean }) {
  return (
    <p id={id} className="mx-auto mt-3 max-w-xs text-center text-xs leading-relaxed text-muted-foreground">
      {googleSignIn ? 'If Google sign-in creates an account for you, you confirm' : 'By creating an account, you confirm'} you are {legal.minimumAccountAge} or older and agree to our{' '}
      <Link href={legal.terms.href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary-ink underline underline-offset-2">
        Terms<span className="sr-only"> (opens in a new tab)</span>
      </Link>. Read our{' '}
      <Link href={legal.privacy.href} target="_blank" rel="noopener noreferrer" className="font-medium text-primary-ink underline underline-offset-2">
        Privacy Policy<span className="sr-only"> (opens in a new tab)</span>
      </Link>.
    </p>
  );
}

export type AuthFlowView =
  | 'login-credentials'
  | 'signup-form'
  | 'signup-otp'
  | 'entry'
  | 'otp'
  | 'password';

interface UnifiedAuthFlowProps {
  initialView?: AuthFlowView;
  initialEmail?: string;
  defaultMode?: AuthMode;
}

type CredentialFieldProps = Pick<ComponentProps<'input'>, 'disabled' | 'defaultValue' | 'aria-describedby'> & {
  id: string;
  name: 'email' | 'password';
  autoComplete: 'username' | 'current-password' | 'new-password';
};

function CredentialField({ id, name, autoComplete, disabled, ...props }: CredentialFieldProps) {
  const field = useRef<HTMLInputElement>(null);
  const [visible, setVisible] = useState(false);
  const isPassword = name === 'password';

  function clearField() {
    const input = field.current;
    if (!input) return;
    input.value = '';
    input.focus();
  }

  return (
    <div className="flex min-h-12 items-center gap-1 rounded-2xl border border-border/80 bg-background/70 px-1 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15">
      {!isPassword && <Mail aria-hidden="true" className="ms-2.5 size-4 shrink-0 text-muted-foreground" />}
      <input
        {...props}
        ref={field}
        id={id}
        name={name}
        type={isPassword ? (visible ? 'text' : 'password') : 'email'}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        placeholder=" "
        required
        disabled={disabled}
        className="peer h-11 min-w-0 flex-1 cursor-text rounded-lg bg-transparent px-2 text-base text-foreground caret-current outline-none disabled:cursor-default disabled:opacity-50 md:text-sm [&::-ms-clear]:hidden [&::-ms-reveal]:hidden"
      />
      <button
        type="button"
        aria-label={isPassword ? 'Clear password' : 'Clear email address'}
        aria-controls={id}
        disabled={disabled}
        onClick={clearField}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring peer-placeholder-shown:invisible disabled:cursor-default disabled:opacity-50"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
      {isPassword && <PasswordVisibilityToggle inputId={id} visible={visible} onToggle={() => setVisible(!visible)} inline disabled={disabled} />}
    </div>
  );
}

export function UnifiedAuthFlow({
  initialView,
  initialEmail = '',
  defaultMode = 'login',
}: UnifiedAuthFlowProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectedFrom = localPath(authDestination(searchParams.get('redirectedFrom')));
  const urlError = searchParams.get('error');

  const startsAtCode = initialView === 'signup-otp' || initialView === 'otp';
  const [mode, setMode] = useState<AuthMode>(() => {
    if (initialView === 'signup-form' || startsAtCode) return 'signup';
    if (initialView === 'login-credentials' || initialView === 'password') return 'login';
    return defaultMode;
  });
  const [loginWithCode, setLoginWithCode] = useState(false);
  const formPanelId = useId();
  const legalNoticeId = useId();
  const credentialForm = useRef<HTMLFormElement>(null);
  const loginShake = useRef<Animation | null>(null);
  const isSignupForm = mode === 'signup';

  // Form Fields State
  const [email, setEmail] = useState(initialEmail);
  const [fullName, setFullName] = useState('');

  const [challenge, setChallenge] = useState<EmailCodeChallenge | null>(
    startsAtCode && initialEmail ? { email: initialEmail, purpose: 'signup', sentAt: 0 } : null,
  );
  const [codeOpen, setCodeOpen] = useState(startsAtCode && Boolean(initialEmail));

  // Async & feedback state
  const [isPending, startTransition] = useTransition();
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(urlError);
  const [showRegisteredNotice, setShowRegisteredNotice] = useState(false);

  function navigateToMode(newMode: AuthMode) {
    setMode(newMode);
    const destination = redirectedFrom === '/' ? '' : `?redirectedFrom=${encodeURIComponent(redirectedFrom)}`;
    window.history.replaceState(null, '', `/${newMode}${destination}`);
  }

  // Switch between Sign In and Sign Up modes cleanly
  const switchMode = (newMode: AuthMode) => {
    if (mode === newMode || isPending || isGoogleLoading) return;

    const draft = credentialForm.current && new FormData(credentialForm.current);
    if (draft) {
      setEmail(String(draft.get('email') ?? ''));
      if (isSignupForm) setFullName(String(draft.get('fullName') ?? ''));
    }
    setErrorMsg(null);
    setShowRegisteredNotice(false);
    navigateToMode(newMode);
  };

  // ── 1. Google OAuth Authentication ─────────────────────────────────────────
  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    setErrorMsg(null);

    try {
      const supabase = createSupabaseBrowserClient();
      const origin = window.location.origin;
      const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent(redirectedFrom)}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });

      if (error) {
        setErrorMsg(error.message);
        setIsGoogleLoading(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to connect to Google.');
      setIsGoogleLoading(false);
    }
  };

  // ── 2. Sign In: Direct Email + Password Login ──────────────────────────────
  const handleLoginSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;
    loginShake.current?.cancel();
    setErrorMsg(null);
    setShowRegisteredNotice(false);

    const form = e.currentTarget;
    const formData = new FormData(form);
    formData.set('email', String(formData.get('email') ?? '').trim().toLowerCase());
    if (loginWithCode) {
      requestEmailCode(formData, 'login');
      return;
    }
    formData.set('redirectedFrom', redirectedFrom);

    startTransition(async () => {
      try {
        const result = await login(formData);
        if (!('destination' in result)) {
          setErrorMsg(result.error);
          if (result.credentialsRejected && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            const easing = getComputedStyle(form).getPropertyValue('--ease-ui-in-out').trim() || 'ease-in-out';
            loginShake.current = form.animate?.({
              transform: ['translateX(0)', 'translateX(-6px)', 'translateX(5px)', 'translateX(-2px)', 'translateX(0)'],
              easing,
            }, 240) ?? null;
          }
          return;
        }

        window.dispatchEvent(
          new CustomEvent('hgn:auth-state-changed', { detail: result.profile })
        );

        router.replace(result.destination);
        router.refresh();
      } catch {
        setErrorMsg("We couldn't connect. Try again.");
      }
    });
  };

  // Email signup
  const handleSignupFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;
    setErrorMsg(null);

    const formData = new FormData(e.currentTarget);
    const passwordValidation = validateNewPassword(formData.get('password'));
    if ('error' in passwordValidation) {
      setErrorMsg(passwordValidation.error);
      return;
    }

    const sanitizedEmail = String(formData.get('email') ?? '').trim().toLowerCase();
    const submittedName = String(formData.get('fullName') ?? '').trim();
    formData.set('email', sanitizedEmail);
    formData.set('fullName', submittedName);
    requestEmailCode(formData, 'signup');
  };

  function requestEmailCode(formData: FormData, purpose: AuthMode) {
    startTransition(async () => {
      try {
        const res = await (purpose === 'login' ? sendLoginOtpAction : sendSignupOtpAction)(formData);
        if ('alreadyRegistered' in res && res.alreadyRegistered && res.email) {
          setEmail(res.email);
          setChallenge(null);
          setCodeOpen(false);
          setLoginWithCode(true);
          setShowRegisteredNotice(true);
          navigateToMode('login');
          return;
        }
        if (!res.success || !res.email) {
          setErrorMsg(res.error ?? 'The code could not be sent. Try again.');
          return;
        }
        setEmail(res.email);
        if (purpose === 'signup') {
          setFullName(String(formData.get('fullName') ?? ''));
          const password = credentialForm.current?.querySelector<HTMLInputElement>('input[name="password"]');
          if (password) password.value = '';
        }
        setChallenge({ email: res.email, purpose, sentAt: Date.now() });
        setCodeOpen(true);
      } catch {
        setErrorMsg('We couldn’t connect. Try again.');
      }
    });
  }


  return (
    <div
      role="region"
      aria-label={mode === 'signup' ? 'Sign up' : 'Sign in'}
      className="account-panel relative self-start"
    >
      <>
          <div className="flex flex-col items-center text-center">
            <Link
              href="/"
              className="group mb-4 inline-flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95"
              aria-label="HiddenGems Nepal home"
            >
              <Image
                src="/icons/HiddenGemsNepal_Affinity.svg"
                alt="HiddenGems Nepal"
                width={160}
                height={120}
                loading="eager"
                decoding="async"
                className="h-14 w-auto object-contain drop-shadow-xs dark:hidden"
              />
              <Image
                src="/icons/HiddenGemsNepal_Affinityy.svg"
                alt="HiddenGems Nepal"
                width={160}
                height={120}
                loading="eager"
                decoding="async"
                className="hidden h-14 w-auto object-contain drop-shadow-xs dark:block"
              />
            </Link>

            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground leading-tight">
              {isSignupForm ? 'Create your account' : 'Sign in'}
            </h1>
          </div>

          <div
            role="group"
            aria-label="Account mode"
            className="relative isolate mt-5 grid grid-cols-2 rounded-xl border border-border/80 bg-muted p-1"
          >
            {authModes.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={mode === value}
                aria-controls={formPanelId}
                disabled={isPending || isGoogleLoading}
                onClick={() => switchMode(value)}
                className="h-11 cursor-pointer rounded-lg px-2 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default"
              >
                {label}
              </button>
            ))}
            <div
              aria-hidden="true"
              data-mode={mode}
              className="auth-mode-highlight pointer-events-none absolute inset-1 grid grid-cols-2 bg-card text-sm font-semibold text-foreground"
            >
              {authModes.map(({ value, label }) => (
                <span key={value} className="grid place-items-center px-2">
                  {label}
                </span>
              ))}
            </div>
          </div>
      </>

      {/* ════════════════════════════════════════════════════════════════════════
         VIEW 1: SIGN IN — DIRECT EMAIL + PASSWORD (Instant Login)
         ════════════════════════════════════════════════════════════════════════ */}
      {!isSignupForm && (
        <div id={formPanelId} className="auth-mode-content">
          {showRegisteredNotice && (
            <p role="status" className="mt-5 rounded-2xl border border-primary/25 bg-primary/10 p-3.5 text-sm text-foreground">
              You&apos;re already signed up with this email. Sign in to continue.
            </p>
          )}
          {/* Error Banner */}
          {errorMsg && (
            <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-2xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive animate-in fade-in-50">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="leading-relaxed font-medium">
                <p>{errorMsg}</p>
                {errorMsg.toLowerCase().includes('forgot password') && (
                  <Link
                    href="/forgot-password"
                    className="mt-1.5 inline-block text-[11px] font-bold text-primary hover:underline"
                  >
                    Reset your password with a 6-digit code →
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* Social Sign In (Google OAuth) */}
          <AccountLegalNotice id={legalNoticeId} googleSignIn />
          <button
            type="button"
            aria-describedby={legalNoticeId}
            onClick={handleGoogleSignIn}
            disabled={isPending || isGoogleLoading}
            className="mt-3 flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-border/80 bg-background/80 px-4 text-sm font-semibold text-foreground shadow-xs transition-[border-color,background-color,box-shadow,color] duration-200 hover:border-border hover:bg-muted/60 active:scale-[0.99] disabled:opacity-60"
          >
            {isGoogleLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Connecting to Google...</span>
              </>
            ) : (
              <>
                <GoogleIcon className="h-5 w-5 transition-transform duration-200 group-hover:scale-110" />
                <span>Continue with Google</span>
              </>
            )}
          </button>

          {/* Hairline Divider */}
          <div className="relative my-6 text-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border/70" />
            </div>
            <span className="relative bg-card px-3 text-[11px] font-medium text-muted-foreground/85">
              {loginWithCode ? 'or sign in with an email code' : 'or sign in with password'}
            </span>
          </div>

          {/* Email + Password Form */}
          <form ref={credentialForm} onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="space-y-1.5 text-left">
              <label
                htmlFor="login-email-input"
                className="text-xs font-semibold text-foreground/80"
              >
                Email address
              </label>
              <CredentialField id="login-email-input" name="email" autoComplete="username" defaultValue={email} disabled={isPending} />
            </div>

            {!loginWithCode && <div className="space-y-1.5 text-left">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password-input"
                  className="text-xs font-semibold text-foreground/80"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="inline-flex items-center gap-1 text-xs font-medium text-foreground/75 hover:text-primary transition-colors"
                >
                  <span>Forgot password?</span>
                  <Lock className="h-3 w-3 text-muted-foreground" />
                </Link>
              </div>
              <CredentialField id="login-password-input" name="password" autoComplete="current-password" disabled={isPending} />
            </div>}

            <Button
              type="submit"
              disabled={isPending}
              className="mt-2 h-12 w-full cursor-pointer rounded-2xl bg-primary text-sm font-semibold text-primary-foreground transition-[background-color,scale] duration-150 ease-ui-out hover:bg-[color-mix(in_srgb,var(--color-primary),black_10%)] motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 gap-1.5"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{loginWithCode ? 'Sending code…' : 'Signing in…'}</span>
                </>
              ) : (
                <>
                  <span>{loginWithCode ? 'Send code' : 'Sign in'}</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
            <button type="button" disabled={isPending || isGoogleLoading} onClick={() => { setLoginWithCode(!loginWithCode); setErrorMsg(null); }}
              className="min-h-11 w-full cursor-pointer rounded-lg px-3 text-sm font-medium text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50">
              {loginWithCode ? 'Use my password instead' : 'Sign in with an email code'}
            </button>
          </form>

        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
         VIEW 2: SIGN UP — STEP 1: REGISTRATION FORM (Email, Handle, Password)
         Flow: email -> password & confirm password -> validate OTP
         ════════════════════════════════════════════════════════════════════════ */}
      {isSignupForm && (
        <div id={formPanelId} className="auth-mode-content">
          <p className="mx-auto mt-3 max-w-[320px] text-center text-xs leading-relaxed text-muted-foreground sm:text-sm">
            We’ll email you a six-digit verification code.
          </p>
          <AccountLegalNotice id={legalNoticeId} />

          {/* Error Banner */}
          {errorMsg && (
            <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-2xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive animate-in fade-in-50">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="leading-relaxed font-medium">
                <p>{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Social Sign Up (Google OAuth) */}
          <button
            type="button"
            aria-describedby={legalNoticeId}
            onClick={handleGoogleSignIn}
            disabled={isPending || isGoogleLoading}
            className="mt-6 flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-border/80 bg-background/80 px-4 text-sm font-semibold text-foreground shadow-xs transition-[border-color,background-color,box-shadow,color] duration-200 hover:border-border hover:bg-muted/60 active:scale-[0.99] disabled:opacity-60"
          >
            {isGoogleLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Connecting to Google...</span>
              </>
            ) : (
              <>
                <GoogleIcon className="h-5 w-5 transition-transform duration-200 group-hover:scale-110" />
                <span>Sign up with Google</span>
              </>
            )}
          </button>

          {/* Hairline Divider */}
          <div className="relative my-6 text-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-border/70" />
            </div>
            <span className="relative bg-card px-3 text-[11px] font-medium text-muted-foreground/85">
              or register with email
            </span>
          </div>

          {/* Registration Form */}
          <form ref={credentialForm} onSubmit={handleSignupFormSubmit} className="space-y-3.5">
            <div className="space-y-1.5 text-left">
              <label
                htmlFor="signup-fullname-input"
                className="text-xs font-semibold text-foreground/80"
              >
                Full name
              </label>
              <Input
                id="signup-fullname-input"
                name="fullName"
                type="text"
                maxLength={profileNameMaxLength}
                autoComplete="name"
                required
                defaultValue={fullName}
                disabled={isPending}
                className="h-11 rounded-2xl border-border/80 bg-background/70 px-4 text-sm text-foreground placeholder:text-muted-foreground transition-[border-color,background-color,box-shadow,color] focus:border-primary focus:ring-4 focus:ring-primary/15"
              />
            </div>

            {/* Email Address */}
            <div className="space-y-1.5 text-left">
              <label
                htmlFor="signup-email-input"
                className="text-xs font-semibold text-foreground/80"
              >
                Email address
              </label>
              <CredentialField id="signup-email-input" name="email" autoComplete="username" defaultValue={email} disabled={isPending} />
            </div>

            {/* Password */}
            <div className="space-y-1.5 text-left">
              <label
                htmlFor="signup-password-input"
                className="text-xs font-semibold text-foreground/80"
              >
                Password
              </label>
              <CredentialField id="signup-password-input" name="password" autoComplete="new-password" aria-describedby="signup-password-help" disabled={isPending} />
              <p id="signup-password-help" className="text-xs text-muted-foreground">{passwordHint}</p>
            </div>

            <Button
              type="submit"
              aria-describedby={legalNoticeId}
              disabled={isPending}
              className="mt-3 h-12 w-full cursor-pointer rounded-2xl bg-primary text-sm font-semibold text-primary-foreground transition-[background-color,scale] duration-150 ease-ui-out hover:bg-[color-mix(in_srgb,var(--color-primary),black_10%)] motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 gap-1.5"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending code...</span>
                </>
              ) : (
                <>
                  <span>Send code</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </form>

        </div>
      )}

      {challenge?.purpose === mode && !codeOpen && (
        <button type="button" disabled={isPending || isGoogleLoading} onClick={() => setCodeOpen(true)}
          className="mt-2 min-h-11 w-full cursor-pointer rounded-lg px-3 text-sm font-medium text-primary-ink hover:underline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50">
          Enter a code you already received
        </button>
      )}
      {challenge && <EmailCodeDialog key={challenge.sentAt} challenge={challenge} open={codeOpen} onClose={() => setCodeOpen(false)}
        returnFocus={() => credentialForm.current?.querySelector('input[name="email"]') ?? null} redirectedFrom={redirectedFrom} />}
    </div>
  );
}

export default UnifiedAuthFlow;
