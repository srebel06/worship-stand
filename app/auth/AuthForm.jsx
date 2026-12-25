'use client';

import { useActionState } from 'react';
import Link from 'next/link';

export default function AuthForm({ mode, action }) {
  const [state, formAction, pending] = useActionState(action, null);
  const up = mode === 'up';
  return (
    <main className="auth">
      <form action={formAction} className="authCard">
        <img className="authLogo" src="/logo.png" alt="" width="72" height="72" />
        <h1>Worship <span>stand</span></h1>
        <p className="mut">{up ? 'Create your account. Use the email your leader added to the team.' : 'Sign in to see this week’s charts.'}</p>
        {up && (<label>Name<input name="name" required autoComplete="name" /></label>)}
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required minLength={8} autoComplete={up ? 'new-password' : 'current-password'} /></label>
        {!up && <p className="small fp"><Link href="/auth/forgot-password">Forgot password?</Link></p>}
        {state?.error && <p className="err">{state.error}</p>}
        <button className="pri" disabled={pending}>{pending ? 'One moment…' : up ? 'Create account' : 'Sign in'}</button>
        <p className="mut small">
          {up ? <>Already have an account? <Link href="/auth/sign-in">Sign in</Link></> : <>First time here? <Link href="/auth/forgot-password?setup=1">Set up your account</Link></>}
        </p>
      </form>
    </main>
  );
}
