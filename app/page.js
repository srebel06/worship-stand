import { Suspense } from 'react';
import { getMember } from '@/lib/guard';
import { sql } from '@/lib/db';
import { signOut } from './auth/actions';
import StandApp from '@/components/StandApp';

async function Gate() {
  const me = await getMember();
  if (!me) {
    return (
      <main className="auth"><div className="authCard">
        <h1>Not on the team yet</h1>
        <p className="mut">You’re signed in, but your email isn’t on the team list. Ask your worship leader to add you, then refresh.</p>
        <form action={signOut}><button>Sign out</button></form>
      </div></main>
    );
  }
  const [settings] = await sql`select church_name, ccli_license, live_enabled from settings where id = 1`;
  return <StandApp me={me} settings={settings} signOut={signOut} />;
}

export default function Home() {
  return <Suspense fallback={<p style={{ padding: 24 }}>Loading…</p>}><Gate /></Suspense>;
}
