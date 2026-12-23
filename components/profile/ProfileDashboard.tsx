'use client';

import { useState, useEffect, useTransition, useRef } from 'react';
import Link from 'next/link';
import { Dialog } from '@base-ui/react/dialog';
import { Tabs } from '@base-ui/react/tabs';
import {
  Compass,
  Gem,
  Bookmark,
  Award,
  Settings,
  Star,
  Copy,
  Check,
  ArrowUpRight,
  Loader2,
  Clock,
  CheckCircle2,
  Plus,
  UploadCloud,
  Camera,
  Pencil,
  Lock,
  X,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { useActionFeedback } from '@/components/layout/action-feedback';
import { PasswordVisibilityToggle } from '@/components/auth/PasswordVisibilityToggle';
import { PlaceCardLocation } from '@/components/places/PlaceCardFrame';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { UserAvatar } from '@/components/ui/user-avatar';
import {
  NEPAL_AVATAR_PRESETS,
  resolveUserAvatar,
} from '@/lib/constants/avatars';
import { updateAvatar, updateProfile, uploadAvatar } from '@/app/profile/actions';
import {
  sendProfilePasswordOtpAction,
  verifyProfilePasswordOtpAction,
} from '@/app/(auth)/actions';
import { passwordHint, validateNewPassword } from '@/lib/security/password';
import { AvatarCropModal } from './AvatarCropModal';
import { AccountSettings } from './AccountSettings';
import { SocialContactFields } from './SocialContactFields';
import { ProfilePlacePhoto } from './ProfilePlacePhoto';
import { getProfilePlacePhotos } from '@/lib/utils/media';
import { EditPlaceModal } from '@/components/places/EditPlaceModal';
import type { Category, District, PlaceCardData } from '@/lib/types/places';
import { parsePostgisPoint } from '@/lib/utils/geo';
import type { SocialContact } from '@/lib/profile-social-contact';
import { explorerHref } from '@/lib/profile-identity';
import { getExplorerAchievements } from '@/lib/profile-achievements';
import { getProfileBanner, type ProfileBannerId } from '@/lib/profile-banners';
import { ProfileBanner } from './ProfileBanner';
import { ProfileBannerPicker } from './ProfileBannerPicker';
import './profile-dashboard.css';

const profileTabs = [
  { value: 'submissions', label: 'My places', icon: Gem },
  { value: 'saved', label: 'Saved', icon: Bookmark },
  { value: 'badges', label: 'Badges', icon: Award },
  { value: 'settings', label: 'Settings', icon: Settings },
] as const;

export interface SubmittedPlaceItem extends Pick<
  PlaceCardData,
  'description' | 'why_special' | 'category_id' | 'district_id' | 'best_season' | 'budget' | 'travel_tips' | 'map_url'
> {
  id: string;
  name: string;
  slug: string;
  status: string;
  hidden_score: number;
  created_at: string;
  location?: unknown;
  districts?: { name: string } | Array<{ name: string }> | null;
  place_images?: Array<{ image_url: string; sort_order: number }>;
}

export interface SavedPlaceItem {
  place_id: string;
  created_at: string;
  places: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    hidden_score?: number | null;
    average_rating?: number | null;
    review_count?: number | null;
    districts?: { name: string } | Array<{ name: string }> | null;
    place_images?: Array<{ image_url: string; sort_order: number }>;
  } | Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    hidden_score?: number | null;
    average_rating?: number | null;
    review_count?: number | null;
    districts?: { name: string } | Array<{ name: string }> | null;
    place_images?: Array<{ image_url: string; sort_order: number }>;
  }> | null;
}

interface ProfileDashboardProps {
  initialTab: 'saved' | 'submissions' | 'settings';
  pendingEmail?: string;
  closureStatus: 'available' | 'pending' | 'unavailable';
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  };
  profile: (SocialContact & {
    id: string;
    username: string | null;
    full_name: string | null;
    email: string | null;
    bio: string | null;
    show_bio: boolean;
    avatar_url: string | null;
    profile_banner: string | null;
    created_at: string;
  }) | null;
  googleAvatarUrl: string | null;
  submittedPlaces: SubmittedPlaceItem[];
  savedPlaces: SavedPlaceItem[];
  submittedPlacesFailed: boolean;
  savedPlacesFailed: boolean;
  reviewsCount: number;
  sharedPlacesCount: number;
  categories: Category[];
  districts: District[];
}

export function ProfileDashboard({
  initialTab,
  user,
  profile,
  pendingEmail,
  closureStatus,
  googleAvatarUrl,
  submittedPlaces,
  savedPlaces,
  submittedPlacesFailed,
  savedPlacesFailed,
  reviewsCount,
  sharedPlacesCount,
  categories,
  districts,
}: ProfileDashboardProps) {
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [isAvatarModalOpen, setIsAvatarModalOpen] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);

  // Circular Cropper & Custom Upload State
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [editingPlace, setEditingPlace] = useState<PlaceCardData | null>(null);

  // Profile data states
  const [usernameInput, setUsernameInput] = useState(profile?.username || user.email?.split('@')[0] || '');
  const [fullNameInput, setFullNameInput] = useState(profile?.full_name || '');
  const [bioInput, setBioInput] = useState(profile?.bio || '');
  const [showBio, setShowBio] = useState(profile?.show_bio ?? false);

  const [avatarSelection, setAvatarSelection] = useState<string | null | undefined>();
  const [bannerSelection, setBannerSelection] = useState<ProfileBannerId>();
  const currentBanner = bannerSelection ?? getProfileBanner(profile?.profile_banner).id;
  const { avatarUrl: currentAvatarUrl, isAutomatic } = resolveUserAvatar(
    avatarSelection === undefined ? profile?.avatar_url : avatarSelection,
    googleAvatarUrl,
  );

  const [isPending, startTransition] = useTransition();

  // Security & Password Change with Email OTP State
  const [passwordStep, setPasswordStep] = useState<1 | 2>(1);
  const [passwordOtp, setPasswordOtp] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isPasswordPending, setIsPasswordPending] = useState(false);
  const [passwordCooldown, setPasswordCooldown] = useState(0);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    return () => { if (cropImageSrc) URL.revokeObjectURL(cropImageSrc); };
  }, [cropImageSrc]);

  // Password OTP Resend Cooldown
  useEffect(() => {
    if (passwordCooldown <= 0) return;
    const interval = setInterval(() => {
      setPasswordCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [passwordCooldown]);

  // Resolve user info
  const handle: string =
    profile?.username ||
    (typeof user.user_metadata?.username === 'string' ? user.user_metadata.username : '') ||
    (typeof user.email === 'string' ? user.email.split('@')[0] : '') ||
    'explorer';
  const displayName = profile?.full_name?.trim() ||
    (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '') ||
    'Your profile';

  const totalSubmissions = submittedPlaces.length;
  const approvedSubmissions = submittedPlaces.filter((p) => p.status === 'APPROVED').length;
  const totalSaved = savedPlaces.length;
  const { points, level, nextGoal, badges } = getExplorerAchievements({
    shared: totalSubmissions,
    approved: approvedSubmissions,
    saved: totalSaved,
    reviews: reviewsCount,
  });
  const stats = [
    { label: 'Shared', count: sharedPlacesCount },
    { label: 'On map', count: approvedSubmissions },
    { label: 'Saved', count: totalSaved },
    { label: 'Reviews', count: reviewsCount },
  ];
  const publicProfile = explorerHref(profile?.id);

  // Copy handle action
  const report = useActionFeedback();
  const handleCopyHandle = async () => {
    try {
      await navigator.clipboard.writeText(`@${handle}`);
      setCopiedHandle(true);
      report('success', 'Username copied.');
      setTimeout(() => setCopiedHandle(false), 2000);
    } catch {
      report('error', 'Could not copy your username.');
    }
  };

  const publishAvatar = (avatarUrl: string | null) => {
    setAvatarSelection(avatarUrl);
    window.dispatchEvent(new CustomEvent('hgn:profile-updated', { detail: { avatarUrl } }));
    report('success', 'Profile photo updated.');
  };

  const handleSelectAvatar = async (url: string | null) => {
    if (isSavingAvatar) return;
    setIsSavingAvatar(true);
    try {
      const result = await updateAvatar(url);
      if ('error' in result) {
        report('error', result.error);
        return;
      }
      publishAvatar(result.avatarUrl);
      setIsAvatarModalOpen(false);
    } catch {
      report('error', 'Could not save your photo. Try again.');
    } finally {
      setIsSavingAvatar(false);
    }
  };

  // Gallery file select handler -> triggers circular cropping
  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      report('error', 'Choose a JPG, PNG, or WebP image.');
      return;
    }

    if (file.size > 3_500_000) {
      report('error', 'Choose an image no larger than 3.5 MB.');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setCropImageSrc(objectUrl);
    setIsAvatarModalOpen(false);
    setIsCropModalOpen(true);
  };

  // Cropped blob confirmed -> upload to storage
  const handleCropConfirmed = async (croppedBlob: Blob) => {
    if (isUploadingAvatar) return;
    setIsUploadingAvatar(true);

    try {
      const file = new File([croppedBlob], 'avatar.jpg', { type: 'image/jpeg' });
      const formData = new FormData();
      formData.set('avatar_file', file);
      const res = await uploadAvatar(formData);

      if ('error' in res) {
        report('error', res.error);
        return;
      }
      publishAvatar(res.avatarUrl);
      setIsCropModalOpen(false);
      setCropImageSrc(null);
    } catch {
      report('error', 'Could not upload your photo. Try again.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  // Save profile settings
  const handleSaveSettings = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending) return;
    const formData = new FormData(e.currentTarget);
    formData.set('username', usernameInput);
    formData.set('fullName', fullNameInput);
    formData.set('bio', bioInput);
    formData.set('showBio', String(showBio));

    startTransition(async () => {
      const res = await updateProfile(formData).catch(() => null);
      if (!res?.success) {
        report('error', res?.error || 'Could not save your profile. Try again.');
        return;
      }

      window.dispatchEvent(new CustomEvent('hgn:profile-updated', {
        detail: { username: usernameInput, fullName: fullNameInput },
      }));
      report('success', 'Profile saved.');
    });
  };

  // ── Password Change Handlers ────────────────────────────────────────────────
  const handleRequestPasswordOtp = async () => {
    setIsPasswordPending(true);
    setPasswordFeedback(null);

    const res = await sendProfilePasswordOtpAction().catch(() => null);
    setIsPasswordPending(false);

    if (!res || res.error) {
      setPasswordFeedback({ type: 'error', text: res?.error || 'Could not send the code. Try again.' });
    } else {
      setPasswordStep(2);
      setPasswordCooldown(60);
      setPasswordFeedback({
        type: 'success',
        text: 'Check your email for the code.',
      });
    }
  };

  const handleVerifyAndUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (passwordOtp.length !== 6) {
      setPasswordFeedback({ type: 'error', text: 'Enter the 6-digit code.' });
      return;
    }

    const passwordValidation = validateNewPassword(newPasswordInput);
    if ('error' in passwordValidation) {
      setPasswordFeedback({ type: 'error', text: passwordValidation.error });
      return;
    }

    setIsPasswordPending(true);
    const formData = new FormData();
    formData.append('token', passwordOtp);
    formData.append('newPassword', newPasswordInput);

    const res = await verifyProfilePasswordOtpAction(formData).catch(() => null);
    setIsPasswordPending(false);

    if (!res || res.error) {
      setPasswordFeedback({ type: 'error', text: res?.error || 'Could not save your password. Try again.' });
    } else {
      setPasswordFeedback({
        type: 'success',
        text: 'Password saved.',
      });
      setPasswordStep(1);
      setPasswordOtp('');
      setNewPasswordInput('');
      setShowNewPassword(false);
      setTimeout(() => setPasswordFeedback(null), 5000);
    }
  };

  return (
    <div className="profile-dashboard">
      <header className="profile-header">
        <div className="relative">
          <ProfileBanner banner={currentBanner} />
          <Button type="button" variant="outline" className="absolute top-3 end-3 h-9 bg-card px-3 text-xs" onClick={() => {
            setActiveTab('settings');
            window.requestAnimationFrame(() => document.getElementById('profile-banner-settings')?.focus());
          }}>
            Change banner
          </Button>
        </div>
        <div className="profile-identity">
          <div className="relative shrink-0 self-start">
            <UserAvatar src={currentAvatarUrl} label={`Profile photo for @${handle}`} loading="eager" className="size-20 rounded-2xl ring-4 ring-card sm:size-25" />
            <button
              type="button"
              onClick={() => setIsAvatarModalOpen(true)}
              aria-label="Change photo"
              title="Change photo"
              className="absolute -end-2 -bottom-2 grid size-10 cursor-pointer place-items-center rounded-xl border-2 border-card bg-primary text-primary-foreground transition-colors hover:bg-primary/80"
            >
              <Camera aria-hidden="true" className="size-4" />
            </button>
          </div>
          <div className="min-w-0 self-start pt-1 sm:pt-3">
              <h1 className="profile-name wrap-anywhere">{displayName}</h1>
            <button
              type="button"
              onClick={handleCopyHandle}
              className="mt-1 inline-flex min-h-8 max-w-full cursor-pointer items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-primary-ink"
              aria-label={`Copy username @${handle}`}
            >
              <span className="truncate">@{handle}</span>
              {copiedHandle ? <Check aria-hidden="true" className="size-3.5 shrink-0 text-primary-ink" /> : <Copy aria-hidden="true" className="size-3.5 shrink-0" />}
            </button>
            {profile?.bio && <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted-foreground wrap-anywhere sm:text-base">{profile.bio}</p>}
          </div>
          <div className="profile-edit-button flex flex-wrap gap-2">
            {publicProfile && <Link href={publicProfile} prefetch={false} className={buttonVariants({ variant: 'outline', className: 'h-10' })}>
              Public profile <ArrowUpRight aria-hidden="true" />
            </Link>}
            <Button type="button" variant="outline" onClick={() => setActiveTab('settings')} className="h-10">
              <Pencil aria-hidden="true" /> Edit profile
            </Button>
          </div>
        </div>
        <dl className="profile-stats">
          {stats.map(({ label, count }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
      </header>

      <Tabs.Root value={activeTab} onValueChange={setActiveTab} className="profile-sections">
        <Tabs.List className="profile-tabs" aria-label="Profile sections">
          {profileTabs.map(({ value, label, icon: Icon }) => (
            <Tabs.Tab key={value} value={value} className="profile-tab">
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {label}
            </Tabs.Tab>
          ))}
        </Tabs.List>

        <Tabs.Panel value="submissions" className="profile-panel">
          <div className="profile-section-heading">
            <h2>My places</h2>
            <Link href="/submit" className={buttonVariants({ className: 'h-10' })}>
              <Plus aria-hidden="true" /> Share a place
            </Link>
          </div>

          {submittedPlacesFailed ? (
            <p role="alert" className="profile-empty text-destructive">Could not load your places. Try refreshing.</p>
          ) : submittedPlaces.length === 0 ? (
            <div className="profile-empty">
              <Gem aria-hidden="true" className="profile-empty-icon" />
              <h3>No places shared yet</h3>
              <p>Places you share will show up here.</p>
            </div>
          ) : (
            <div className="profile-place-grid">
              {submittedPlaces.map((place) => {
                const photos = getProfilePlacePhotos(place.place_images);
                const isApproved = place.status === 'APPROVED';
                const isUnderReview = place.status === 'PENDING';
                const districtName = Array.isArray(place.districts)
                  ? place.districts[0]?.name
                  : place.districts?.name;

                return (
                  <article
                    key={place.id}
                    className="profile-place-card group"
                  >
                    <div className="gem-card-media">
                      <ProfilePlacePhoto photos={photos} name={place.name} />
                      <div className="absolute top-3 start-3 z-10">
                        {isApproved ? (
                          <span className="profile-photo-label">
                            <CheckCircle2 aria-hidden="true" className="size-3.5 text-emerald-700 dark:text-emerald-400" /> On map
                          </span>
                        ) : isUnderReview ? (
                          <span className="profile-photo-label">
                            <Clock aria-hidden="true" className="size-3.5 text-primary-ink" /> In review
                          </span>
                        ) : (
                          <span className="profile-photo-label">
                            {place.status === 'REJECTED' ? 'Not approved' : 'Not listed'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="profile-place-body">
                      <div className="gem-card-location"><PlaceCardLocation district={districtName} /></div>
                      <h3 className="gem-card-title line-clamp-2">{place.name}</h3>
                      <p className="gem-card-summary line-clamp-2">{place.description}</p>

                      <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                        <span className="text-xs text-muted-foreground">Score {place.hidden_score}</span>
                        <div className="flex items-center gap-2">
                          {(isApproved || isUnderReview) && (
                            <Link
                              href={`/places/${place.slug}`}
                              aria-label={`View ${place.name}`}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-1.5 text-sm font-medium text-primary-ink hover:underline"
                            >
                              View <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                            </Link>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Edit ${place.name}`}
                            onClick={() => {
                              const coords = parsePostgisPoint(place.location);
                              const cardData: PlaceCardData = {
                                ...place,
                                latitude: coords?.lat ?? null,
                                longitude: coords?.lng ?? null,
                                average_rating: 0,
                                review_count: 0,
                                submitted_by: user.id,
                                categories: null,
                                districts: districtName ? { name: districtName } : null,
                                cover_image_url: photos[0] ?? null,
                                image_urls: photos,
                              };
                              setEditingPlace(cardData);
                            }}
                            className="h-10 px-2.5"
                          >
                            <Pencil aria-hidden="true" className="size-3.5" /> Edit
                          </Button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Tabs.Panel>

      {/* ── Tab Content: Saved Wishlist ──────────────────────────────────── */}
        <Tabs.Panel value="saved" className="profile-panel">
          <div className="profile-section-heading">
            <h2>Saved places</h2>
            <Link href="/explore" className={buttonVariants({ variant: 'outline', className: 'h-10' })}>
              <Compass aria-hidden="true" /> Find places
            </Link>
          </div>

          {savedPlacesFailed ? (
            <p role="alert" className="profile-empty text-destructive">Could not load your saved places. Try refreshing.</p>
          ) : savedPlaces.length === 0 ? (
            <div className="profile-empty">
              <Bookmark aria-hidden="true" className="profile-empty-icon" />
              <h3>No saved places yet</h3>
              <p>Save a place to find it here later.</p>
            </div>
          ) : (
            <div className="profile-place-grid">
              {savedPlaces.map((row) => {
                const place = Array.isArray(row.places) ? row.places[0] : row.places;
                if (!place) return null;
                const photos = getProfilePlacePhotos(place.place_images);
                const districtName = Array.isArray(place.districts)
                  ? place.districts[0]?.name
                  : place.districts?.name;

                return (
                  <Link
                    key={place.id}
                    href={`/places/${place.slug}`}
                    className="profile-place-card group"
                  >
                    <div className="gem-card-media">
                      <ProfilePlacePhoto photos={photos} name={place.name} />
                      {Boolean(place.average_rating && place.average_rating > 0) && (
                        <span className="profile-photo-label absolute top-3 end-3 z-10">
                          <Star aria-hidden="true" className="size-3.5 fill-primary text-primary" />
                          <span>{place.average_rating?.toFixed(1)}</span>
                        </span>
                      )}
                    </div>

                    <div className="profile-place-body">
                      <div className="gem-card-location"><PlaceCardLocation district={districtName} /></div>
                      <h3 className="gem-card-title line-clamp-2 transition-colors group-hover:text-primary-ink">{place.name}</h3>
                      <p className="gem-card-summary line-clamp-2">{place.description}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="badges" className="profile-panel">
          <div className="profile-section-heading"><h2>Badges</h2></div>
          <div className="profile-level">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <span className="font-semibold">Level {level}</span>
              <span className="text-sm text-muted-foreground tabular-nums">{points}{nextGoal ? ` / ${nextGoal}` : ''} points</span>
            </div>
            {nextGoal && <progress aria-label="Points to the next level" value={points} max={nextGoal} />}
          </div>
          <ul className="profile-badges">
            {badges.map(({ name, hint, earned, icon: Icon }) => (
              <li key={name}>
                <span className="profile-badge-icon" data-earned={earned}><Icon aria-hidden="true" className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold">{name}</h3>
                  <p className="text-sm text-muted-foreground">{hint}</p>
                </div>
                <span className="profile-badge-status" data-earned={earned}>{earned ? 'Earned' : 'Locked'}</span>
              </li>
            ))}
          </ul>
        </Tabs.Panel>

        <Tabs.Panel value="settings" className="profile-panel">
          <div className="profile-section-heading"><h2>Settings</h2></div>
          <ProfileBannerPicker current={currentBanner} sharedPlaces={sharedPlacesCount} onSave={setBannerSelection} />
          <div className="profile-settings">
            <form onSubmit={handleSaveSettings} className="profile-settings-card" aria-busy={isPending}>
              <h3>Profile</h3>
              <div className="profile-settings-photo">
                <UserAvatar src={currentAvatarUrl} className="size-11 rounded-xl" />
                <Button type="button" variant="outline" onClick={() => setIsAvatarModalOpen(true)} className="h-10">Change photo</Button>
              </div>
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <div className="relative">
                  <span aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">@</span>
                  <Input id="username" value={usernameInput} onChange={(e) => setUsernameInput(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} aria-describedby="profile-username-help" autoComplete="username" className="h-11 ps-8" maxLength={20} minLength={3} required />
                </div>
                <p id="profile-username-help" className="text-xs text-muted-foreground">3–20 lowercase letters, numbers, or underscores.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="fullName">Name</Label>
                <Input id="fullName" value={fullNameInput} onChange={(e) => setFullNameInput(e.target.value)} autoComplete="name" className="h-11" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bio">About you</Label>
                <textarea id="bio" value={bioInput} onChange={(e) => setBioInput(e.target.value)} rows={3}
                  className="block w-full rounded-lg border border-input bg-background px-3 py-2 text-base focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 sm:text-sm" />
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                  <input type="checkbox" checked={showBio} onChange={(event) => setShowBio(event.target.checked)} disabled={isPending} className="size-4 accent-primary" />
                  Show my bio on my public profile
                </label>
              </div>
              <SocialContactFields idPrefix="profile" values={profile} disabled={isPending} />
              <Button type="submit" disabled={isPending} className="h-11 justify-self-start">
                {isPending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                {isPending ? 'Saving…' : 'Save changes'}
              </Button>
            </form>

            <section className="profile-settings-card" aria-labelledby="profile-password-heading">
              <h3 id="profile-password-heading">Password</h3>
              {passwordFeedback && (
                <p role={passwordFeedback.type === 'error' ? 'alert' : 'status'} className={passwordFeedback.type === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
                  {passwordFeedback.text}
                </p>
              )}
              {passwordStep === 1 ? (
                <>
                  <p className="text-sm leading-relaxed text-muted-foreground">We’ll email you a 6-digit code.</p>
                  <Button type="button" variant="outline" onClick={handleRequestPasswordOtp} disabled={isPasswordPending} className="h-11 justify-self-start">
                    {isPasswordPending ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <Lock aria-hidden="true" />}
                    {isPasswordPending ? 'Sending…' : 'Change password'}
                  </Button>
                </>
              ) : (
                <form onSubmit={handleVerifyAndUpdatePassword} className="grid gap-4" aria-busy={isPasswordPending}>
                  <div className="space-y-2">
                    <Label htmlFor="passwordOtp">Email code</Label>
                    <Input id="passwordOtp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={passwordOtp}
                      onChange={(e) => setPasswordOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} disabled={isPasswordPending} className="h-11 tracking-widest" />
                    {user.email && <p className="text-xs text-muted-foreground wrap-anywhere">Sent to {user.email}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="profileNewPassword">New password</Label>
                    <div className="relative">
                      <Input id="profileNewPassword" type={showNewPassword ? 'text' : 'password'} autoComplete="new-password"
                        aria-describedby="profile-password-help"
                        value={newPasswordInput} onChange={(e) => setNewPasswordInput(e.target.value)} disabled={isPasswordPending} className="h-11 pe-16" />
                      <PasswordVisibilityToggle inputId="profileNewPassword" visible={showNewPassword} onToggle={() => setShowNewPassword((visible) => !visible)} />
                    </div>
                    <p id="profile-password-help" className="text-xs text-muted-foreground">{passwordHint}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" className="h-11" disabled={isPasswordPending || passwordOtp.length !== 6 || !newPasswordInput}>
                      {isPasswordPending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                      {isPasswordPending ? 'Saving…' : 'Save password'}
                    </Button>
                    <Button type="button" variant="ghost" className="h-11" disabled={isPasswordPending} onClick={() => {
                      setPasswordStep(1);
                      setPasswordOtp('');
                      setNewPasswordInput('');
                      setShowNewPassword(false);
                      setPasswordFeedback(null);
                    }}>Cancel</Button>
                  </div>
                  <div className="flex min-h-8 items-center text-sm text-muted-foreground">
                    {passwordCooldown > 0 ? <span className="tabular-nums">Resend in {passwordCooldown}s</span> : (
                      <button type="button" onClick={handleRequestPasswordOtp} disabled={isPasswordPending} className="min-h-10 cursor-pointer font-medium text-primary-ink hover:underline">
                        Resend code
                      </button>
                    )}
                  </div>
                </form>
              )}
            </section>
            <AccountSettings email={user.email} pendingEmail={pendingEmail} closureStatus={closureStatus} />
          </div>
        </Tabs.Panel>
      </Tabs.Root>

      <Dialog.Root open={isAvatarModalOpen} onOpenChange={(open) => { if (!isSavingAvatar) setIsAvatarModalOpen(open); }}>
        <Dialog.Portal>
          <Dialog.Backdrop className="site-dialog-backdrop" />
          <Dialog.Popup className="nav-surface fixed top-1/2 left-1/2 z-61 max-h-[calc(100dvh-1.5rem)] w-[min(33rem,calc(100%_-_1.5rem))] -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6" aria-busy={isSavingAvatar}>
            <div className="flex items-center justify-between gap-3">
              <Dialog.Title className="text-lg font-semibold tracking-tight">Profile photo</Dialog.Title>
              <Dialog.Close disabled={isSavingAvatar} aria-label="Close photo picker" className="nav-tool"><X aria-hidden="true" className="size-4" /></Dialog.Close>
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-xl border p-3">
              <UserAvatar src={currentAvatarUrl} className="size-12 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-1">
                <input ref={avatarFileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFileSelected} className="hidden" aria-label="Choose a photo" />
                <Button type="button" variant="outline" disabled={isSavingAvatar || isUploadingAvatar} onClick={() => avatarFileInputRef.current?.click()} className="h-10">
                  <UploadCloud aria-hidden="true" /> Upload photo
                </Button>
                <Dialog.Description className="text-xs text-muted-foreground">JPG, PNG, or WebP, up to 3.5 MB.</Dialog.Description>
              </div>
              {!isAutomatic && (
                <Button type="button" variant="ghost" disabled={isSavingAvatar} onClick={() => void handleSelectAvatar(null)} className="h-10">
                  Reset photo
                </Button>
              )}
            </div>

            <details className="site-faq-item rounded-xl border px-3">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm font-semibold">
                Pick an avatar <Plus aria-hidden="true" className="size-4 shrink-0 text-primary-ink" />
              </summary>
              <div className="grid grid-cols-2 gap-2 pb-3 sm:grid-cols-5">
                {NEPAL_AVATAR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isSavingAvatar}
                    aria-pressed={currentAvatarUrl === preset.url}
                    onClick={() => void handleSelectAvatar(preset.url)}
                    className="flex min-w-0 cursor-pointer flex-col items-center gap-2 rounded-lg border p-2 text-center text-xs font-medium transition-colors hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10 disabled:cursor-wait"
                  >
                    <UserAvatar src={preset.url} className="size-11" />
                    <span className="wrap-anywhere">{preset.name}</span>
                  </button>
                ))}
              </div>
            </details>
            {isSavingAvatar && <p role="status" className="text-sm text-muted-foreground">Saving photo…</p>}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <AvatarCropModal
        isOpen={isCropModalOpen}
        imageSrc={cropImageSrc}
        onClose={() => {
          setIsCropModalOpen(false);
          setCropImageSrc(null);
        }}
        onConfirm={handleCropConfirmed}
        isUploading={isUploadingAvatar}
      />
      {/* ── Destination Details Edit Modal ──────────────────────────────── */}
      {editingPlace && (
        <EditPlaceModal
          isOpen={Boolean(editingPlace)}
          onClose={() => setEditingPlace(null)}
          place={editingPlace}
          categories={categories}
          districts={districts}
        />
      )}
    </div>
  );
}
