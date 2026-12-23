'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { requestProfileEmailChange, setAccountClosureRequest } from '@/app/profile/actions';
import { contact } from '@/lib/constants/contact';
import { signOutInBrowser } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function AccountSettings({
  email,
  pendingEmail,
  closureStatus,
}: {
  email?: string;
  pendingEmail?: string;
  closureStatus: 'available' | 'pending' | 'unavailable';
}) {
  const router = useRouter();
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [confirmClosure, setConfirmClosure] = useState(false);
  const [pending, startTransition] = useTransition();

  function sendEmailChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus(null);
    startTransition(async () => {
      const result = await requestProfileEmailChange(data).catch(() => null);
      if (!result || 'error' in result) {
        setStatus({ text: result?.error || 'Could not request an email change. Try again.', error: true });
        return;
      }
      form.reset();
      setStatus({ text: 'Check your current and new inboxes for confirmation links.' });
    });
  }

  function signOut(scope: 'local' | 'global') {
    setStatus(null);
    startTransition(async () => {
      const result = await signOutInBrowser(scope).catch(() => null);
      if (!result?.success) {
        setStatus({ text: result?.error ?? 'Could not sign out. Try again.', error: true });
        return;
      }
      router.replace('/');
      router.refresh();
    });
  }

  function updateClosure(intent: 'request' | 'cancel') {
    setConfirmClosure(false);
    setStatus(null);
    startTransition(async () => {
      const result = await setAccountClosureRequest(intent).catch(() => null);
      if (!result?.success) {
        setStatus({ text: result?.error ?? 'Could not update your closure request. Try again.', error: true });
        return;
      }
      setStatus({ text: intent === 'request' ? 'Account closure requested.' : 'Account closure request cancelled.' });
    });
  }

  return (
    <section className="profile-settings-card" aria-labelledby="profile-account-heading" aria-busy={pending}>
      <h3 id="profile-account-heading">Account</h3>
      <div className="space-y-3">
        <h4 className="text-sm font-semibold">Email address</h4>
        {email && (
          <>
            <p className="wrap-anywhere text-sm text-muted-foreground">{email}</p>
            {pendingEmail && (
              <p className="wrap-anywhere text-sm text-muted-foreground">Confirm the change to {pendingEmail} using the links in both inboxes.</p>
            )}
            <form onSubmit={sendEmailChange} className="space-y-2">
              <Label htmlFor="profile-new-email">New email address</Label>
              <Input id="profile-new-email" name="email" type="email" autoComplete="email" maxLength={254} required disabled={pending} className="h-11" />
              <Button type="submit" variant="outline" disabled={pending} className="h-11">Send confirmation emails</Button>
            </form>
          </>
        )}
        <a href={contact.mailto} className="text-sm font-medium text-primary-ink hover:underline">Contact account support</a>
      </div>
      <div className="space-y-3 border-t border-border pt-4">
        <h4 className="text-sm font-semibold">Sessions</h4>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={pending} className="h-11" onClick={() => signOut('local')}>Sign out on this device</Button>
          <Button type="button" variant="outline" disabled={pending} className="h-11" onClick={() => signOut('global')}>Sign out everywhere</Button>
        </div>
      </div>
      <div className="space-y-3 border-t border-border pt-4">
        <h4 className="text-sm font-semibold">Close account</h4>
        {closureStatus === 'unavailable' ? (
          <p role="alert" className="text-sm text-muted-foreground">Could not load your closure request. Refresh the page or contact support.</p>
        ) : closureStatus === 'pending' ? (
          <>
            <p className="text-sm text-muted-foreground">Staff will review your request. You can cancel it while it is pending.</p>
            <Button type="button" variant="outline" disabled={pending} className="h-11" onClick={() => updateClosure('cancel')}>Cancel closure request</Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Staff review requests before closing an account. Closure removes your profile, saved places, ratings, and shared contact links. Submitted places may remain visible without your name.</p>
            <Button type="button" variant="outline" disabled={pending} className="h-11" onClick={() => setConfirmClosure(true)}>Request account closure</Button>
          </>
        )}
      </div>
      {status && <p role={status.error ? 'alert' : 'status'} className={status.error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{status.text}</p>}
      <ConfirmationDialog
        open={confirmClosure}
        title="Request account closure?"
        description="This sends a request to staff for review. You can cancel while it is pending."
        confirmLabel="Send closure request"
        onCancel={() => setConfirmClosure(false)}
        onConfirm={() => updateClosure('request')}
      />
    </section>
  );
}
