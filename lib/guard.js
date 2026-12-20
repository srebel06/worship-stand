import { auth } from '@/lib/auth/server';
import { sql } from '@/lib/db';

// Returns { email, name, role } for a signed-in team member, or null.
export async function getMember() {
  const { data } = await auth.getSession();
  const email = data?.user?.email?.toLowerCase();
  if (!email) return null;
  const rows = await sql`select email, name, role from members where email = ${email}`;
  if (rows[0]) return { ...rows[0], userName: data.user.name };
  // First person to sign in to an empty team becomes the admin.
  const [{ n }] = await sql`select count(*)::int as n from members`;
  if (n === 0) {
    await sql`insert into members (email, name, role) values (${email}, ${data.user.name || ''}, 'admin') on conflict do nothing`;
    return { email, name: data.user.name, role: 'admin', userName: data.user.name };
  }
  return null;
}

export const canEdit = (m) => m && (m.role === 'admin' || m.role === 'leader');
export const isAdmin = (m) => m && m.role === 'admin';

export function json(data, status = 200) {
  return Response.json(data, { status });
}

// Wrap a route handler: requires a member, optionally a minimum role.
export function guarded(handler, need = 'member') {
  return async (req, ctx) => {
    const me = await getMember();
    if (!me) return json({ error: 'Not signed in or not on the team' }, 401);
    if (need === 'edit' && !canEdit(me)) return json({ error: 'Leaders only' }, 403);
    if (need === 'admin' && !isAdmin(me)) return json({ error: 'Admins only' }, 403);
    try {
      return await handler(req, ctx, me);
    } catch (e) {
      console.error(e);
      return json({ error: e.message || 'Server error' }, 500);
    }
  };
}
