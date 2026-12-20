'use server';

import { auth } from '@/lib/auth/server';
import { sql } from '@/lib/db';
import { redirect } from 'next/navigation';

export async function signIn(_prev, formData) {
  const { error } = await auth.signIn.email({
    email: String(formData.get('email') || '').trim().toLowerCase(),
    password: String(formData.get('password') || ''),
  });
  if (error) return { error: error.code === 'invalid_credentials' ? 'Wrong email or password.' : error.message || 'Could not sign in.' };
  redirect('/');
}

// Only emails an admin has added to the team can create an account (the very first one becomes admin).
export async function signUp(_prev, formData) {
  const email = String(formData.get('email') || '').trim().toLowerCase();
  const [{ n }] = await sql`select count(*)::int as n from members`;
  if (n > 0) {
    const rows = await sql`select 1 from members where email = ${email}`;
    if (!rows.length) return { error: "That email isn't on the team list yet. Ask your worship leader to add you." };
  }
  const { error } = await auth.signUp.email({
    email,
    name: String(formData.get('name') || '').trim(),
    password: String(formData.get('password') || ''),
  });
  if (error) return { error: error.message || 'Could not create account.' };
  redirect('/');
}

export async function signOut() {
  await auth.signOut();
  redirect('/auth/sign-in');
}
