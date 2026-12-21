'use server';

import { createSupabaseServerClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { getGoogleAvatar, NEPAL_AVATAR_PRESETS } from '@/lib/constants/avatars';

type AvatarUpdate = { avatarUrl: string | null } | { error: string };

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
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'You must be logged in to update your avatar.' };
  }

  if (selection === null) return saveAvatar(supabase, user.id, getGoogleAvatar(user));

  const preset = NEPAL_AVATAR_PRESETS.find(({ url }) => url === selection);
  if (!preset) return { error: 'Choose an available preset or upload a photo.' };
  return saveAvatar(supabase, user.id, preset.url);
}

const avatarExtensions = new Map([['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp']]);

export async function uploadAvatar(formData: FormData): Promise<AvatarUpdate> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'You must be logged in to update your avatar.' };
  }

  const file = formData.get('avatar_file');
  if (!(file instanceof File) || file.size === 0) {
    return { error: 'Please choose an image file to upload.' };
  }

  // Max 8MB
  if (file.size > 8 * 1024 * 1024) {
    return { error: 'Image size must be less than 8MB.' };
  }

  const fileExt = avatarExtensions.get(file.type);
  if (!fileExt) return { error: 'Choose a JPG, PNG, or WebP image.' };

  const cleanName = `${user.id}/${crypto.randomUUID()}.${fileExt}`;

  const { error: uploadError } = await supabase.storage
    .from('profile-avatars')
    .upload(cleanName, file, {
      contentType: file.type,
    });

  if (uploadError) {
    console.error('[uploadAvatar] Storage upload error:', uploadError);
    return { error: uploadError.message || 'Failed to upload image. Please try again.' };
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
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: 'You must be logged in to update your profile.' };
  }

  const rawUsername = formData.get('username')?.toString();
  const fullName = formData.get('fullName')?.toString().trim();
  const bio = formData.get('bio')?.toString().trim();

  const updates: Record<string, string | null> = {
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

  if (fullName !== undefined) updates.full_name = fullName;
  if (bio !== undefined) updates.bio = bio;

  const { error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', user.id);

  if (error) {
    console.error('[updateProfile] Supabase error:', error);
    return { error: error.message };
  }

  // Sync auth user metadata
  await supabase.auth.updateUser({
    data: {
      ...(updates.username ? { username: updates.username } : {}),
      ...(fullName ? { full_name: fullName } : {}),
    },
  });

  revalidatePath('/profile');
  revalidatePath('/', 'layout');
  return { success: true };
}
