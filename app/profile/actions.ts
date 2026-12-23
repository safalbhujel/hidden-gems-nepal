'use server';

import { createSupabaseServerClient, getActiveUser } from '@/lib/supabase/server';
import { allowUserWrite } from '@/lib/security/rate-limit';
import { encodePhoto } from '@/lib/security/upload';
import { z } from 'zod';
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
  const values = z.object({ username: text(20), fullName: text(150), bio: text(1500) }).safeParse({
    username: formData.get('username'), fullName: formData.get('fullName'), bio: formData.get('bio'),
  });
  if (!values.success) return { error: 'Check the length of your username, name, and bio.' };
  if (!await allowUserWrite('profile-write', user.id)) return { error: 'Please wait before making more profile changes.' };
  const { username: rawUsername, fullName, bio } = values.data;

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

  if (fullName !== null) updates.full_name = fullName;
  if (bio !== null) updates.bio = bio;

  const { error } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', user.id);

  if (error) {
    console.error('[updateProfile] Supabase error:', error);
    return { error: error.code === '23505' ? 'This handle is already taken.' : 'Your profile could not be updated.' };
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
