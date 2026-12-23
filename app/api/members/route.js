import { guarded, json } from '@/lib/guard';
import { sql } from '@/lib/db';
import { ensureAuthUser } from '@/lib/neonAuthAdmin';

export const GET = guarded(async () => json(await sql`select email, name, role, added_at from members order by role, lower(coalesce(name, email))`), 'admin');

export const POST = guarded(async (req) => {
  const b = await req.json();
  const email = (b.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Enter a valid email' }, 400);
  const role = ['admin', 'leader', 'musician'].includes(b.role) ? b.role : 'musician';
  await sql`insert into members (email, name, role) values (${email}, ${b.name || null}, ${role}) on conflict (email) do update set name = coalesce(excluded.name, members.name), role = excluded.role`;
  const acct = await ensureAuthUser(email, b.name || undefined);
  return json({ ok: true, account: acct.ok ? 'ready' : acct.reason });
}, 'admin');

export const DELETE = guarded(async (req, ctx, me) => {
  const { email } = await req.json();
  if (email === me.email) return json({ error: "You can't remove yourself" }, 400);
  await sql`delete from members where email = ${email}`;
  return json({ ok: true });
}, 'admin');
