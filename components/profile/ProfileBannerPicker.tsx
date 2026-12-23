'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { Check, Loader2, Lock } from 'lucide-react';
import { updateProfileBanner } from '@/app/profile/actions';
import { useActionFeedback } from '@/components/layout/action-feedback';
import { Button } from '@/components/ui/button';
import { profileBanners, type ProfileBannerId } from '@/lib/profile-banners';
import { ProfileBanner } from './ProfileBanner';

export function ProfileBannerPicker({ current, sharedPlaces, onSave }: {
  current: ProfileBannerId;
  sharedPlaces: number;
  onSave: (banner: ProfileBannerId) => void;
}) {
  const [selected, setSelected] = useState(current);
  const [saving, startTransition] = useTransition();
  const report = useActionFeedback();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || selected === current) return;
    startTransition(async () => {
      const result = await updateProfileBanner(selected).catch(() => null);
      if (!result || 'error' in result) {
        report('error', result?.error ?? 'Could not save your banner. Please try again.');
        return;
      }
      onSave(result.banner);
      report('success', 'Profile banner updated.');
    });
  }

  return (
    <form onSubmit={save} id="profile-banner-settings" tabIndex={-1} aria-busy={saving} className="profile-settings-card mb-4 scroll-mt-24">
      <fieldset disabled={saving} aria-describedby="profile-banner-progress" className="min-w-0 space-y-3">
        <legend className="text-base font-semibold">Profile banner</legend>
        <p id="profile-banner-progress" className="text-sm text-muted-foreground">
          Choose a banner or unlock more by sharing places. {sharedPlaces} {sharedPlaces === 1 ? 'place' : 'places'} shared.
        </p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {profileBanners.map((banner) => {
            const locked = sharedPlaces < banner.sharedPlaces && banner.id !== current;
            return (
              <label key={banner.id} className={locked ? 'min-w-0 cursor-not-allowed' : 'min-w-0 cursor-pointer'}>
                <input type="radio" name="profile_banner" value={banner.id} checked={selected === banner.id}
                  disabled={locked} onChange={() => setSelected(banner.id)} className="peer sr-only" />
                <span className="relative grid h-full content-start gap-1 rounded-lg border bg-background p-2 peer-checked:border-primary peer-checked:bg-primary/5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring">
                  <ProfileBanner banner={banner.id} className={`profile-banner-sample${locked ? ' opacity-65' : ''}`} />
                  <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                    {banner.name}
                    {banner.id === current && <Check aria-hidden="true" className="size-3.5 shrink-0 text-primary-ink" />}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    {locked && <Lock aria-hidden="true" className="size-3 shrink-0" />}
                    {banner.id === current ? 'Current banner' : banner.sharedPlaces === 0 ? 'Free' : locked ? `Share ${banner.sharedPlaces} places` : 'Unlocked'}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <Button type="submit" disabled={saving || selected === current} className="justify-self-start">
        {saving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
        {saving ? 'Saving…' : 'Save banner'}
      </Button>
    </form>
  );
}
