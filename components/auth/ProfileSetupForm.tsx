'use client';

import { useActionState, useState } from 'react';
import { completeProfileSetup } from '@/app/(auth)/actions';
import { SocialContactFields } from '@/components/profile/SocialContactFields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { profileNameMaxLength } from '@/lib/profile-identity';
import type { SocialContact } from '@/lib/profile-social-contact';

export function ProfileSetupForm({ next, username, fullName }: { next: string; username: string; fullName: string }) {
  const [{ error }, submit, pending] = useActionState(completeProfileSetup, {});
  const [handle, setHandle] = useState(username);
  const [name, setName] = useState(fullName);
  const [links, setLinks] = useState<SocialContact>({});

  return (
    <div className="account-panel">
      <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Set up your profile</h1>
      <p className="mt-2 text-sm text-muted-foreground">You can edit these details anytime in Profile settings.</p>

      <form action={submit} className="mt-6 space-y-5" aria-busy={pending}>
        <input type="hidden" name="next" value={next} />
        <div className="space-y-1.5">
          <Label htmlFor="setup-full-name">
            Full name <span aria-hidden="true" className="text-destructive">*</span>
          </Label>
          <Input id="setup-full-name" name="fullName" value={name} onChange={(event) => setName(event.target.value)}
            autoComplete="name" maxLength={profileNameMaxLength} required disabled={pending} className="h-11" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="setup-username">Username (optional)</Label>
          <Input id="setup-username" name="username" value={handle} onChange={(event) => setHandle(event.target.value)} maxLength={20}
            autoComplete="username" autoCapitalize="none" spellCheck={false} disabled={pending}
            aria-describedby="setup-username-help" className="h-11" />
          <p id="setup-username-help" className="text-xs text-muted-foreground">3–20 lowercase letters, numbers, or underscores.</p>
        </div>

        <SocialContactFields idPrefix="profile-setup" disabled={pending} values={links}
          onChange={(field, value) => setLinks((previous) => ({ ...previous, [field]: value }))} />

        {error && <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending} className="h-11 flex-1">Save and continue</Button>
          <Button type="submit" name="setupAction" value="skip" variant="outline" disabled={pending} className="h-11">
            Skip optional details
          </Button>
        </div>
      </form>
    </div>
  );
}
