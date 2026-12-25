'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';

export default function ForgotForm({ requestReset, resetPassword, setup = false }) {
  const title = setup ? <>Set up <span>your account</span></> : <>Reset <span>password</span></>;
  const [sendState, sendAction, sending] = useActionState(requestReset, null);
  const [resetState, resetAction, resetting] = useActionState(resetPassword, null);
  const [again, setAgain] = useState(false);
  const step2 = (sendState?.sent || resetState?.sent) && !again;
  const email = resetState?.email || sendState?.email || '';

  return (
    <main className="auth">
      {!step2 ? (
        <form action={(fd) => { setAgain(false); return sendAction(fd); }} className="authCard">
          <img className="authLogo" src="/logo.png" alt="" width="72" height="72" />
          <h1>{title}</h1>
          <p className="mut">{setup ? 'Use the email your worship leader added to the team. We\'ll send you a 6-digit code to set your password.' : 'Enter your email and we\'ll send you a 6-digit code.'}</p>
          <label>Email<input name="email" type="email" required autoComplete="email" defaultValue={email} /></label>
          {sendState?.error && <p className="err">{sendState.error}</p>}
          <button className="pri" disabled={sending}>{sending ? 'Sending…' : 'Send code'}</button>
          <p className="mut small"><Link href="/auth/sign-in">Back to sign in</Link></p>
        </form>
      ) : (
        <form action={resetAction} className="authCard">
          <img className="authLogo" src="/logo.png" alt="" width="72" height="72" />
          <h1>{title}</h1>
          <p className="mut">If <b>{email}</b> has an account, a code is on its way from Neon Auth. Check spam if you don't see it in a minute.</p>
          <input type="hidden" name="email" value={email} />
          <label>Code<input name="otp" inputMode="numeric" autoComplete="one-time-code" required maxLength={10} /></label>
          <label>New password<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
          <label>Confirm new password<input name="confirm" type="password" required minLength={8} autoComplete="new-password" /></label>
          {resetState?.error && <p className="err">{resetState.error}</p>}
          <button className="pri" disabled={resetting}>{resetting ? 'One moment…' : setup ? 'Set password and sign in' : 'Set new password'}</button>
          <p className="mut small">
            <button type="button" className="linkish" onClick={() => setAgain(true)}>Send a new code</button>
            {' · '}<Link href="/auth/sign-in">Back to sign in</Link>
          </p>
        </form>
      )}
    </main>
  );
}
