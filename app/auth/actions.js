'use server';

import { auth } from '@/lib/auth/server';
import { redirect } from 'next/navigation';

export async function signIn(_prev, formData) {
  const { error } = await auth.signIn.email({
    email: String(formData.get('email') || '').trim().toLowerCase(),
    password: String(formData.get('password') || ''),
  });
  if (error) return { error: error.code === 'invalid_credentials' ? 'Wrong email or password.' : error.message || 'Could not sign in.' };
  redirect('/');
}

export async function signOut() {
  await auth.signOut();
  redirect('/auth/sign-in');
}

// Forgot password, step 1: email a 6-digit code. Same reply whether or not the account exists.
export async function requestReset(_prev, formData) {
  const email = String(formData.get('email') || '').trim().toLowerCase();
  if (!email) return { error: 'Enter your email.' };
  const { error } = await auth.emailOtp.sendVerificationOtp({ email, type: 'forget-password' });
  if (error && error.status >= 500) return { error: 'Could not send the code. Try again in a minute.' };
  return { sent: true, email };
}

// Step 2: code + new password, then sign straight in.
export async function resetPassword(_prev, formData) {
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const otp = String(formData.get('otp') || '').replace(/\s/g, '');
  const password = String(formData.get('password') || '');
  if (password.length < 8) return { sent: true, email, error: 'Use at least 8 characters.' };
  if (password !== String(formData.get('confirm') || '')) return { sent: true, email, error: "The passwords don't match." };
  const { error } = await auth.emailOtp.resetPassword({ email, otp, password });
  if (error) {
    const msg = /expired/i.test(error.message || '') ? 'That code expired. Send a new one.'
      : /invalid|otp/i.test((error.code || '') + (error.message || '')) ? "That code isn't right. Check the email and try again."
      : error.message || 'Could not reset the password.';
    return { sent: true, email, error: msg };
  }
  const signed = await auth.signIn.email({ email, password });
  if (signed.error) redirect('/auth/sign-in?reset=1');
  redirect('/');
}
