'use server';

import { redirect } from 'next/navigation';
import { cookies, headers } from 'next/headers';
import type { AuthError } from '@supabase/supabase-js';
import { z } from 'zod';
import { parseProfileName, profileNameError } from '@/lib/profile-identity';
import { parseSocialContact } from '@/lib/profile-social-contact';
import { validateNewPassword } from '@/lib/security/password';
import { allowAuthAttempt, allowUserWrite } from '@/lib/security/rate-limit';
import { authDestination, googleReturnCookie, localPath } from '@/lib/security/redirect';
import { appOrigin } from '@/lib/site-origin';
import { supabaseCookieOptions } from '@/lib/supabase/public-config';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getProfileSetup, needsProfileSetup, profileSetupDestination } from '@/lib/supabase/profile-setup';
import { createSupabaseServerClient, getActiveUser, sessionCookies } from '@/lib/supabase/server';
import { validateEmailDomain } from '@/lib/utils/block-burner-emails';
import { revalidatePath } from 'next/cache';

export interface AuthActionResult {
  success?: boolean;
  error?: string;
  email?: string;
  message?: string;
  destination?: string;
}

type LoginResult =
  | { error: string; credentialsRejected?: true }
  | { destination: string };
type SignupOtpResult = AuthActionResult & { alreadyRegistered?: true };

const emailField = z.string().trim().toLowerCase().pipe(z.email().max(254));
const usernameField = z.string().trim().toLowerCase().transform((value) => value.replace(/^@/, '')).pipe(z.string().regex(/^[a-z0-9_]{3,20}$/));
const loginFields = z.object({ email: emailField, password: z.string().min(1).max(1024) });
const codeFields = z.object({ email: emailField, token: z.string().trim().regex(/^\d{6}$/) });
const tryLater = { error: 'Please wait before trying again.' };
const enterCode = { error: 'Enter your 6-digit verification code.' };
const invalidCode = { error: 'The code is invalid or expired. Try again or request a new code.' };
const credentialRejectionCodes = new Set([
  'invalid_credentials', 'email_not_confirmed', 'user_banned', 'user_not_found', 'user_sso_managed',
]);

function reportAuthEmailFailure(purpose: string, error: AuthError) {
  const code = error.code && /^[a-z0-9_]{1,64}$/.test(error.code) ? error.code : 'request_failed';
  console.warn('[auth] Email request failed', { purpose, code, status: error.status });
}

export async function startGoogleSignIn(next: string) {
  const store = await cookies();
  const supabase = await createSupabaseServerClient();
  if (sessionCookies(store).length) {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error || sessionCookies(store).length) {
      return { error: 'Could not sign out of the previous account. Please try again.' };
    }
  }

  const origin = appOrigin((await headers()).get('host'));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${origin}/auth/callback`,
      queryParams: { prompt: 'select_account' },
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url) return { error: 'Could not start Google sign-in. Please try again.' };

  // Keep the return path out of the provider URL so the callback is an exact match.
  store.set(googleReturnCookie, localPath(authDestination(next)), {
    ...supabaseCookieOptions, path: '/auth/callback', httpOnly: true, maxAge: 600,
  });
  return { url: data.url };
}

export async function login(formData: FormData): Promise<LoginResult> {
  const credentials = loginFields.safeParse({ email: formData.get('email'), password: formData.get('password') });
  if (!credentials.success) return { error: 'Enter a valid email and password.', credentialsRejected: true };
  if (!await allowAuthAttempt('login-account', credentials.data.email)) return tryLater;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword(credentials.data);
  if (error?.status === 429) return tryLater;
  if (error?.code && credentialRejectionCodes.has(error.code)) {
    return { error: 'Sign-in failed. Check your email and password.', credentialsRejected: true };
  }
  if (error || !data.user || data.session?.user.id !== data.user.id) {
    return { error: 'Sign-in is unavailable right now. Try again.' };
  }

  const user = data.user;
  const profile = await getProfileSetup(user.id);
  const destination = authDestination(formData.get('redirectedFrom'));
  return { destination: profileSetupDestination(profile, localPath(destination)) };
}

export async function sendLoginOtpAction(formData: FormData): Promise<AuthActionResult> {
  const email = emailField.safeParse(formData.get('email'));
  if (!email.success) return { error: 'Please enter a valid email address.' };
  if (!await allowAuthAttempt('email-send', email.data)) return tryLater;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({ email: email.data, options: { shouldCreateUser: false } });
  // Keep the app response the same for known and unknown accounts.
  const unknownAccount = error?.code === 'user_not_found' ||
    (error?.code === 'otp_disabled' && error.message === 'Signups not allowed for otp');
  if (error && !unknownAccount) {
    reportAuthEmailFailure('sign-in', error);
    return error.status === 429 ? tryLater : { error: 'The sign-in code could not be sent. Try again later.' };
  }
  return { success: true, email: email.data };
}

export async function completeProfileSetup(_previous: AuthActionResult, formData: FormData): Promise<AuthActionResult> {
  const destination = localPath(authDestination(formData.get('next')));
  const supabase = await createSupabaseServerClient();
  const user = await getActiveUser(supabase);
  if (!user) redirect('/login');

  const profile = await getProfileSetup(user.id);
  if (!profile) return { error: 'Your profile could not be loaded. Try again.' };
  if (!needsProfileSetup(profile)) redirect(destination);

  const fullName = parseProfileName(formData.get('fullName'));
  if (!fullName) return { error: profileNameError };

  const now = new Date().toISOString();
  const updates: Record<string, string | null> = { full_name: fullName, profile_setup_completed_at: now, updated_at: now };
  if (formData.get('setupAction') !== 'skip') {
    const input = z.string().trim().safeParse(formData.get('username') ?? '');
    if (!input.success) return { error: 'Enter a valid username.' };
    if (input.data) {
      const username = usernameField.safeParse(input.data);
      if (!username.success) return { error: 'Use 3–20 lowercase letters, numbers, or underscores.' };
      updates.username = username.data;
    }
    const socialContact = parseSocialContact(formData, { omitBlank: true });
    if ('error' in socialContact) return socialContact;
    Object.assign(updates, socialContact.values);
  }
  if (!await allowUserWrite('profile-write', user.id)) return tryLater;

  const update = createSupabaseAdminClient().from('profiles').update(updates).eq('id', user.id);
  const { data: saved, error } = await (profile.profile_setup_completed_at
    ? update.eq('profile_setup_completed_at', profile.profile_setup_completed_at)
    : update.is('profile_setup_completed_at', null)).select('id').maybeSingle();
  if (error) return { error: error.code === '23505' ? 'This username is already taken.' : 'Your profile could not be saved. Try again.' };
  if (!saved) {
    const current = await getProfileSetup(user.id);
    if (!current || needsProfileSetup(current)) return { error: 'Your profile could not be saved. Try again.' };
  }

  revalidatePath('/profile');
  revalidatePath(`/explorers/${user.id}`);
  redirect(destination);
}

export async function sendSignupOtpAction(formData: FormData): Promise<SignupOtpResult> {
  const email = emailField.safeParse(formData.get('email'));
  if (!email.success) return { error: 'Please enter a valid email address.' };
  const validation = validateEmailDomain(email.data);
  if (!validation.isValid) return { error: validation.error ?? 'Please enter a valid email address.' };

  const newPassword = validateNewPassword(formData.get('password'), formData.get('confirmPassword'));
  if ('error' in newPassword) return newPassword;
  const fullName = parseProfileName(formData.get('fullName'));
  if (!fullName) return { error: profileNameError };
  if (!await allowAuthAttempt('email-send', email.data)) return tryLater;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: email.data,
    ...newPassword,
    options: { data: { full_name: fullName } },
  });
  if (error) {
    if (error.code === 'user_already_exists' || error.code === 'email_exists') {
      return { alreadyRegistered: true, email: email.data };
    }
    reportAuthEmailFailure('sign-up', error);
    if (error.status === 429) return tryLater;
    if (error.code === 'weak_password') return { error: 'Choose a different password and try again.' };
    return { error: 'The verification email could not be sent. Try again later.' };
  }
  if (data.session) {
    await supabase.auth.signOut({ scope: 'local' });
    return { error: 'Email verification is currently unavailable. Try again later.' };
  }
  // With email confirmations enabled, repeat signups can return an empty identity list.
  if (data.user?.identities?.length === 0) {
    return { alreadyRegistered: true, email: email.data };
  }
  return { success: true, email: email.data };
}

export async function resendSignupOtpAction(formData: FormData): Promise<AuthActionResult> {
  const email = emailField.safeParse(formData.get('email'));
  if (!email.success) return { error: 'Please enter a valid email address.' };
  if (!await allowAuthAttempt('email-send', email.data)) return tryLater;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.data });
  if (error) {
    reportAuthEmailFailure('sign-up resend', error);
    return error.status === 429 ? tryLater : { error: 'The verification email could not be sent. Try again later.' };
  }
  return { success: true, email: email.data };
}

export async function verifyEmailOtpAction(formData: FormData): Promise<AuthActionResult> {
  const code = codeFields.safeParse({ email: formData.get('email'), token: formData.get('token') });
  if (!code.success) return enterCode;

  if (!await allowAuthAttempt('email-verify', code.data.email)) return tryLater;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.verifyOtp({ ...code.data, type: 'email' });
  if (error?.status === 429) return tryLater;
  if (error || !data.user || !data.session) return invalidCode;

  const profile = await getProfileSetup(data.user.id);
  const destination = localPath(authDestination(formData.get('redirectedFrom')));
  return { success: true, destination: profileSetupDestination(profile, destination) };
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
  if (error) reportAuthEmailFailure('password recovery', error);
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
