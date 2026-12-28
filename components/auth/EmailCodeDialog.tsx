'use client';

import { Dialog } from '@base-ui/react/dialog';
import { ArrowRight, Loader2, Mail, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { resendSignupOtpAction, sendLoginOtpAction, verifyEmailOtpAction } from '@/app/(auth)/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export type EmailCodeChallenge = { email: string; purpose: 'login' | 'signup'; sentAt: number };

const resendWait = 60;

export function EmailCodeDialog({ challenge, open, onClose, returnFocus, redirectedFrom }: {
  challenge: EmailCodeChallenge;
  open: boolean;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
  redirectedFrom: string;
}) {
  const { email, purpose, sentAt } = challenge;
  const codeInput = useRef<HTMLInputElement>(null);
  const id = useId();
  const [cooldown, setCooldown] = useState(sentAt ? resendWait : 0);
  const resendAfter = useRef(sentAt ? sentAt + resendWait * 1000 : 0);
  const [operation, setOperation] = useState<'verify' | 'resend' | null>(null);
  const [error, setError] = useState('');
  const [resent, setResent] = useState(false);
  const coolingDown = cooldown > 0;

  useEffect(() => {
    if (!coolingDown) return;
    const timer = window.setInterval(() => {
      setCooldown(Math.max(0, Math.ceil((resendAfter.current - Date.now()) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [coolingDown]);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (operation) return;
    const formData = new FormData(event.currentTarget);
    formData.set('email', email);
    formData.set('redirectedFrom', redirectedFrom);
    setError('');
    setOperation('verify');
    try {
      const result = await verifyEmailOtpAction(formData);
      if (result.destination) {
        window.location.replace(result.destination);
        return;
      }
      setError(result.error ?? 'The code could not be verified. Try again.');
    } catch {
      setError('We couldn’t connect. Try again.');
    }
    codeInput.current?.select();
    setOperation(null);
  }

  async function resend() {
    if (operation || Date.now() < resendAfter.current) return;
    const formData = new FormData();
    formData.set('email', email);
    setError('');
    setResent(false);
    setOperation('resend');
    try {
      const result = await (purpose === 'login' ? sendLoginOtpAction : resendSignupOtpAction)(formData);
      if (result.success) {
        resendAfter.current = Date.now() + resendWait * 1000;
        setCooldown(resendWait);
        setResent(true);
        if (codeInput.current) codeInput.current.value = '';
        codeInput.current?.focus();
      } else {
        setError(result.error ?? 'The code could not be sent. Try again.');
      }
    } catch {
      setError('We couldn’t connect. Try again.');
    } finally {
      setOperation(null);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next, details) => {
      if (next) return;
      if (operation) details.cancel();
      else onClose();
    }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="site-dialog-backdrop" />
        <Dialog.Popup
          initialFocus={codeInput}
          finalFocus={returnFocus}
          className="nav-surface site-confirmation-popup max-h-[calc(100dvh-1.5rem)] space-y-4 overflow-y-auto text-foreground"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-primary/15 text-primary-ink">
              <Mail aria-hidden="true" className="size-5" />
            </span>
            <Dialog.Close aria-label="Close verification" disabled={Boolean(operation)} className="grid size-11 cursor-pointer place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50">
              <X aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </div>
          <div className="space-y-1.5">
            <Dialog.Title className="text-xl font-semibold tracking-tight">Enter your email code</Dialog.Title>
            <Dialog.Description className="text-sm leading-relaxed text-muted-foreground wrap-anywhere">
              {purpose === 'login' ? 'If an account exists for ' : 'Check '}
              <strong className="font-semibold text-foreground">{email}</strong>
              {purpose === 'login' ? ', look for a six-digit sign-in code in your inbox.' : ' for your six-digit verification code.'}
            </Dialog.Description>
          </div>
          <form onSubmit={verify} className="space-y-3">
            <label htmlFor={id} className="block text-sm font-medium">Verification code</label>
            <Input ref={codeInput} id={id} name="token" type="text" inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9]{6}" maxLength={6} required readOnly={Boolean(operation)} aria-invalid={Boolean(error) || undefined}
              className="h-14 rounded-xl text-center font-mono text-2xl font-semibold tracking-[0.35em] md:text-2xl"
              onChange={() => setError('')} />
            {error && <p role="alert" className="rounded-lg bg-destructive/10 p-2.5 text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={Boolean(operation)} className="h-12 w-full rounded-xl">
              {operation === 'verify' ? <><Loader2 aria-hidden="true" className="size-4 animate-spin" /> Verifying…</> : <>
                {purpose === 'login' ? 'Verify and sign in' : 'Verify email'} <ArrowRight aria-hidden="true" className="size-4" />
              </>}
            </Button>
          </form>
          <div className="space-y-1.5 border-t border-border/70 pt-2 text-sm text-muted-foreground">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <Dialog.Close disabled={Boolean(operation)} className="min-h-11 cursor-pointer font-medium text-primary-ink hover:underline disabled:opacity-50">Change email</Dialog.Close>
              <button type="button" onClick={resend} disabled={Boolean(operation) || cooldown > 0}
                className="min-h-11 cursor-pointer font-medium text-primary-ink hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline">
                {operation === 'resend' ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              </button>
            </div>
            <p className="text-xs" role="status">{resent ? 'Check your inbox for the latest code.' : 'Check your spam folder if the email hasn’t arrived.'}</p>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
