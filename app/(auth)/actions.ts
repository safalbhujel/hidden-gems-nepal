'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getGoogleAvatar, resolveUserAvatar } from '@/lib/constants/avatars';
import { parseSocialContact } from '@/lib/profile-social-contact';
import { validateNewPassword } from '@/lib/security/password';
import { allowAuthAttempt, allowUserWrite } from '@/lib/security/rate-limit';
import { authDestination, localPath } from '@/lib/security/redirect';
import { createSupabaseServerClient, getActiveUser } from '@/lib/supabase/server';
import { validateEmailDomain } from '@/lib/utils/block-burner-emails';

export interface AuthActionResult {
  success?: boolean;
  error?: string;
  email?: string;
  message?: string;
}

type LoginResult = { error: string } | { destination: string; profile: { username: string; avatarUrl: string | null } };

const emailField = z.string().trim().toLowerCase().pipe(z.email().max(254));
const usernameField = z.string().trim().toLowerCase().transform((value) => value.replace(/^@/, '')).pipe(z.string().regex(/^[a-z0-9_]{3,20}$/));
const loginFields = z.object({ email: emailField, password: z.string().min(1).max(1024) });
const codeFields = z.object({ email: emailField, token: z.string().trim().regex(/^\d{6}$/) });
const tryLater = { error: 'Please wait before trying again.' };
const enterCode = { error: 'Enter your 6-digit verification code.' };
const invalidCode = { error: 'The code is invalid or expired. Try again or request a new code.' };

export async function login(formData: FormData): Promise<LoginResult> {
  const credentials = loginFields.safeParse({ email: formData.get('email'), password: formData.get('password') });
  if (!credentials.success) return { error: 'Enter a valid email and password.' };
  if (!await allowAuthAttempt('login-account', credentials.data.email)) return tryLater;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword(credentials.data);
  if (error || !data.user) {
    return { error: error?.status === 429 ? tryLater.error : 'Sign-in failed. Check your email and password.' };
  }

  const user = data.user;
  const { data: profile } = await supabase.from('profiles').select('username, avatar_url').eq('id', user.id).maybeSingle();
  const handle = profile?.username;
  const username = handle || credentials.data.email.split('@')[0];
  const { avatarUrl } = resolveUserAvatar(profile?.avatar_url, getGoogleAvatar(user));
  const destination = authDestination(formData.get('redirectedFrom'));
  const profileSummary = { username, avatarUrl };

  if (!handle) {
    return { destination: `/choose-username?next=${encodeURIComponent(localPath(destination))}`, profile: profileSummary };
  }
  destination.searchParams.set('welcome', '1');
  destination.searchParams.set('user', username);
  return { destination: localPath(destination), profile: profileSummary };
}

export async function saveUsername(formData: FormData): Promise<AuthActionResult> {
  const username = usernameField.safeParse(formData.get('username'));
  if (!username.success) return { error: 'Use 3–20 lowercase letters, numbers, or underscores.' };
  const socialContact = parseSocialContact(formData, { omitBlank: true });
  if ('error' in socialContact) return socialContact;

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  if (!await allowUserWrite('profile-write', user.id)) return tryLater;

  const { error } = await supabase.from('profiles').upsert({
    id: user.id,
    username: username.data,
    ...socialContact.values,
    updated_at: new Date().toISOString(),
  });
  if (error) return { error: error.code === '23505' ? 'This handle is already taken.' : 'Your username could not be saved.' };

  const destination = authDestination(formData.get('next'));
  destination.searchParams.set('welcome', '1');
  destination.searchParams.set('user', username.data);
  redirect(localPath(destination));
}

export async function sendSignupOtpAction(formData: FormData): Promise<AuthActionResult> {
  const email = emailField.safeParse(formData.get('email'));
  if (!email.success) return { error: 'Please enter a valid email address.' };
  const validation = validateEmailDomain(email.data);
  if (!validation.isValid) return { error: validation.error ?? 'Please enter a valid email address.' };

  const username = usernameField.safeParse(formData.get('username'));
  if (!username.success) return { error: 'Use 3–20 lowercase letters, numbers, or underscores.' };
  const newPassword = validateNewPassword(formData.get('password'), formData.get('confirmPassword'));
  if ('error' in newPassword) return newPassword;
  const socialContact = parseSocialContact(formData, { omitBlank: true });
  if ('error' in socialContact) return socialContact;
  if (!await allowAuthAttempt('email-send', email.data)) return tryLater;

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase.from('profiles').select('id').eq('username', username.data).maybeSingle();
  if (existing) return { error: 'This handle is already taken.' };

  const { error } = await supabase.auth.signInWithOtp({ email: email.data, options: { shouldCreateUser: true } });
  if (error) return error.status === 429 ? tryLater : { error: 'The verification email could not be sent. Try again later.' };
  return { success: true, email: email.data };
}

export async function verifyAndCompleteSignupAction(formData: FormData): Promise<AuthActionResult> {
  const code = codeFields.safeParse({ email: formData.get('email'), token: formData.get('token') });
  if (!code.success) return enterCode;

  const username = usernameField.safeParse(formData.get('username'));
  const fullName = z.string().trim().max(100).refine((value) => !value.includes('\0')).safeParse(formData.get('fullName') ?? '');
  if (!username.success || !fullName.success) return { error: 'Check your username and display name.' };
  const newPassword = validateNewPassword(formData.get('password'));
  if ('error' in newPassword) return newPassword;
  const socialContact = parseSocialContact(formData, { omitBlank: true });
  if ('error' in socialContact) return socialContact;
  if (!await allowAuthAttempt('email-verify', code.data.email)) return tryLater;

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase.from('profiles').select('id').eq('username', username.data).maybeSingle();
  if (existing) return { error: 'This handle is already taken.' };
  const { data, error } = await supabase.auth.verifyOtp({ ...code.data, type: 'email' });
  if (error || !data.user) return invalidCode;

  const userId = data.user.id;
  const { data: profile } = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle();
  if (profile?.username) {
    return { error: 'This account already has a username. Use the sign-in or password reset page.' };
  }

  const { error: passwordError } = await supabase.auth.updateUser(newPassword);
  if (passwordError) return { error: 'Your password could not be saved. Choose a different password and try again.' };

  const { error: profileError } = await supabase.from('profiles').upsert({
    id: userId,
    username: username.data,
    full_name: fullName.data || username.data,
    ...socialContact.values,
    updated_at: new Date().toISOString(),
  });
  if (profileError) {
    redirect(`/choose-username?next=${encodeURIComponent(localPath(authDestination(formData.get('redirectedFrom'))))}`);
  }
  return { success: true, email: code.data.email };
}

export async function sendPasswordResetOtpAction(formData: FormData): Promise<AuthActionResult> {
  const email = emailField.safeParse(formData.get('email'));
  if (!email.success) return { error: 'Please enter a valid email address.' };
  if (!await allowAuthAttempt('email-send', email.data)) {
    return { success: true, email: email.data };
  }

  const supabase = await createSupabaseServerClient();
  await sendPasswordRecoveryEmail(supabase, email.data);
  // The response is identical for unknown accounts and sending limits.
  return { success: true, email: email.data };
}

async function sendPasswordRecoveryEmail(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) {
    const code = error.code && /^[a-z0-9_]{1,64}$/.test(error.code) ? error.code : 'request_failed';
    console.warn('[auth] Password email request failed', { code, status: error.status });
  }
  return error;
}

export async function verifyOtpAndSetPasswordAction(formData: FormData): Promise<AuthActionResult> {
  const code = codeFields.safeParse({ email: formData.get('email'), token: formData.get('token') });
  if (!code.success) return enterCode;
  const newPassword = validateNewPassword(formData.get('newPassword'), formData.get('confirmPassword'));
  if ('error' in newPassword) return newPassword;
  if (!await allowAuthAttempt('email-verify', code.data.email)) return tryLater;

  const supabase = await createSupabaseServerClient();
  const { data, error: otpError } = await supabase.auth.verifyOtp({ ...code.data, type: 'recovery' });
  if (otpError || !data.user) return invalidCode;

  const { error } = await supabase.auth.updateUser(newPassword);
  if (error) return { error: 'Your password could not be changed. Choose a different password and request a new code.' };
  return { success: true };
}

export async function sendProfilePasswordOtpAction(): Promise<AuthActionResult> {
  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);
  if (!user?.email) return { error: 'You must be logged in to update your password.' };
  const email = user.email.toLowerCase();
  if (!await allowAuthAttempt('email-send', email)) return tryLater;

  const error = await sendPasswordRecoveryEmail(supabase, email);
  if (error) return error.status === 429 ? tryLater : { error: 'The password code could not be sent. Try again later.' };
  return { success: true, email };
}

export async function verifyProfilePasswordOtpAction(formData: FormData): Promise<AuthActionResult> {
  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);
  if (!user?.email) return { error: 'You must be logged in to update your password.' };

  const code = codeFields.safeParse({ email: user.email, token: formData.get('token') });
  if (!code.success) return enterCode;
  const newPassword = validateNewPassword(formData.get('newPassword'), formData.get('confirmPassword'));
  if ('error' in newPassword) return newPassword;
  if (!await allowAuthAttempt('email-verify', code.data.email)) return tryLater;

  const { data, error: otpError } = await supabase.auth.verifyOtp({ ...code.data, type: 'recovery' });
  if (otpError || data.user?.id !== user.id) return invalidCode;
  const { error } = await supabase.auth.updateUser(newPassword);
  if (error) return { error: 'Your password could not be changed. Choose a different password and request a new code.' };
  return { success: true, message: 'Password updated successfully.' };
}
