'use server';

import { createSupabaseServerClient, getActiveUser } from '@/lib/supabase/server';
import { allowAuthAttempt, allowUserWrite } from '@/lib/security/rate-limit';
import { encodePhoto } from '@/lib/security/upload';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { getGoogleAvatar, NEPAL_AVATAR_PRESETS } from '@/lib/constants/avatars';
import { getProfileBanner, type ProfileBannerId } from '@/lib/profile-banners';
import { parseProfileName, profileNameError } from '@/lib/profile-identity';
import { parseSocialContact } from '@/lib/profile-social-contact';
import { validateEmailDomain } from '@/lib/utils/block-burner-emails';

type AvatarUpdate = { avatarUrl: string | null } | { error: string };

export async function updateProfileBanner(selection: string): Promise<{ banner: ProfileBannerId } | { error: string }> {
  const banner = getProfileBanner(selection);
  if (banner.id !== selection) return { error: 'Choose an available profile banner.' };

  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);
  if (!user) return { error: 'Sign in to change your banner.' };
  if (!await allowUserWrite('profile-write', user.id)) return { error: 'Please wait before making more profile changes.' };

  const { error, data } = await supabase.from('profiles')
    .update({ profile_banner: banner.id, updated_at: new Date().toISOString() })
    .eq('id', user.id).select('id').maybeSingle();
  if (error?.code === '23514' && banner.sharedPlaces > 0) return { error: `Share ${banner.sharedPlaces} places to unlock ${banner.name}.` };
  if (error || !data) return { error: 'Could not save your banner. Please try again.' };

  revalidatePath('/profile');
  revalidatePath(`/explorers/${user.id}`);
  return { banner: banner.id };
}

async function saveAvatar(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  avatarUrl: string | null,
): Promise<AvatarUpdate> {
  const { data, error } = await supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select('id')
    .maybeSingle();

  if (error || !data) {
    console.error('[saveAvatar] Could not update the profile:', error?.message);
    return { error: 'Your profile photo could not be saved. Please try again.' };
  }

  revalidatePath('/profile');
  revalidatePath('/', 'layout');
  return { avatarUrl };
}

export async function updateAvatar(selection: string | null): Promise<AvatarUpdate> {
  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);

  if (!user) {
    return { error: 'You must be logged in to update your avatar.' };
  }

  if (!await allowUserWrite('profile-write', user.id)) return { error: 'Please wait before making more profile changes.' };
  if (selection === null) return saveAvatar(supabase, user.id, getGoogleAvatar(user));

  const preset = NEPAL_AVATAR_PRESETS.find(({ url }) => url === selection);
  if (!preset) return { error: 'Choose an available preset or upload a photo.' };
  return saveAvatar(supabase, user.id, preset.url);
}

export async function uploadAvatar(formData: FormData): Promise<AvatarUpdate> {
  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);

  if (!user) {
    return { error: 'You must be logged in to update your avatar.' };
  }

  const file = formData.get('avatar_file');
  if (!(file instanceof File) || file.size === 0) {
    return { error: 'Please choose an image file to upload.' };
  }

  if (!await allowUserWrite('profile-write', user.id)) return { error: 'Please wait before making more profile changes.' };
  const photo = await encodePhoto(file, 512);
  if (!photo) return { error: 'Choose a valid JPEG, PNG, or WebP image under 3.5 MB.' };
  const cleanName = `${user.id}/${crypto.randomUUID()}.webp`;
  const { error: uploadError } = await supabase.storage
    .from('profile-avatars')
    .upload(cleanName, photo, {
      contentType: 'image/webp',
    });

  if (uploadError) {
    console.error('[uploadAvatar] Storage upload error:', uploadError);
    return { error: 'Failed to upload image. Please try again.' };
  }

  const { data: pubData } = supabase.storage
    .from('profile-avatars')
    .getPublicUrl(cleanName);

  const result = await saveAvatar(supabase, user.id, pubData.publicUrl);
  if ('error' in result) await supabase.storage.from('profile-avatars').remove([cleanName]);
  return result;
}

export async function updateProfile(formData: FormData): Promise<{ success?: boolean; error?: string }> {
  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);

  if (!user) {
    return { error: 'You must be logged in to update your profile.' };
  }

  const text = (max: number) => z.string().trim().max(max).refine((value) => !value.includes('\0')).nullable();
  const fullName = parseProfileName(formData.get('fullName'));
  if (!fullName) return { error: profileNameError };
  const values = z.object({ username: text(20), bio: text(1500) }).safeParse({
    username: formData.get('username'), bio: formData.get('bio'),
  });
  if (!values.success) return { error: 'Check the length of your username and bio.' };
  const socialContact = parseSocialContact(formData);
  if ('error' in socialContact) return socialContact;
  if (!await allowUserWrite('profile-write', user.id)) return { error: 'Please wait before making more profile changes.' };
  const { username: rawUsername, bio } = values.data;
  const showBio = formData.get('showBio');
  if (showBio !== null && showBio !== 'true' && showBio !== 'false') return { error: 'Choose a bio visibility setting.' };

  const updates: Record<string, string | boolean | null> = {
    ...socialContact.values,
    full_name: fullName,
    updated_at: new Date().toISOString(),
  };

  if (rawUsername) {
    const cleanUsername = rawUsername.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      return {
        error:
          'Username must be 3-20 characters long and contain only lowercase letters, numbers, and underscores (_).',
      };
    }

    // Check if username taken by someone else
    const { data: existingUser } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', cleanUsername)
      .neq('id', user.id)
      .maybeSingle();

    if (existingUser) {
      return { error: 'This handle is already taken. Please choose another.' };
    }

    updates.username = cleanUsername;
  }

  if (bio !== null) updates.bio = bio;
  if (showBio !== null) updates.show_bio = showBio === 'true';

  const { data: updated, error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', user.id)
    .select('id')
    .maybeSingle();

  if (error) {
    console.error('[updateProfile] Supabase error:', error);
    return { error: error.code === '23505' ? 'This handle is already taken.' : 'Your profile could not be updated.' };
  }
  if (!updated) return { error: 'Your profile could not be updated.' };

  // Sync auth user metadata
  await supabase.auth.updateUser({
    data: {
      ...(updates.username ? { username: updates.username } : {}),
      full_name: fullName,
    },
  });

  revalidatePath('/profile');
  revalidatePath('/', 'layout');
  return { success: true };
}

export async function requestProfileEmailChange(formData: FormData) {
  const email = z.string().trim().toLowerCase().pipe(z.email().max(254)).safeParse(formData.get('email'));
  if (!email.success) return { error: 'Enter a valid email address.' };
  const validation = validateEmailDomain(email.data);
  if (!validation.isValid) return { error: validation.error ?? 'Enter a valid email address.' };

  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);
  if (!user?.email) return { error: 'Sign in again to change your email address.' };
  if (user.email.toLowerCase() === email.data) return { error: 'Enter a different email address.' };
  if (!await allowAuthAttempt('email-send', user.email.toLowerCase())) return { error: 'Please wait before requesting another email.' };

  const { error } = await supabase.auth.updateUser({ email: email.data });
  if (error) return { error: 'Could not send confirmation emails. Check the address and try again.' };

  revalidatePath('/profile');
  return { pendingEmail: email.data };
}

export async function setAccountClosureRequest(intent: 'request' | 'cancel') {
  if (intent !== 'request' && intent !== 'cancel') return { error: 'Choose an account action.' };
  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);
  if (!user) return { error: 'Sign in again to manage your account.' };
  if (!await allowUserWrite('profile-write', user.id)) return { error: 'Please wait before trying again.' };

  const { error } = await (intent === 'request'
    ? supabase.from('account_closure_requests').upsert({ user_id: user.id }, { onConflict: 'user_id', ignoreDuplicates: true })
    : supabase.from('account_closure_requests').delete().eq('user_id', user.id));
  if (error) return { error: 'Could not update your account closure request. Try again.' };

  revalidatePath('/profile');
  return { success: true };
}
