import { getProfileBanner } from '@/lib/profile-banners';
import { cn } from '@/lib/utils';
import './profile-banner.css';

export function ProfileBanner({ banner, className }: { banner?: string | null; className?: string }) {
  return <div aria-hidden="true" className={cn('profile-banner', className)} data-banner={getProfileBanner(banner).id} />;
}
