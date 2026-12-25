import { guarded, json } from '@/lib/guard';
import { sql } from '@/lib/db';

// Each person's own capo per song. The key stays the setlist's; only the capo is personal.
export const GET = guarded(async (_req, _ctx, me) => {
  const rows = await sql`select song_id, capo from capo_prefs where email = ${me.email}`;
  return json(Object.fromEntries(rows.map((r) => [r.song_id, r.capo])));
});

export const PUT = guarded(async (req, _ctx, me) => {
  const b = await req.json();
  if (!b.song_id) return json({ error: 'Missing song' }, 400);
  if (b.capo === null || b.capo === undefined || b.capo === '') {
    await sql`delete from capo_prefs where email = ${me.email} and song_id = ${b.song_id}`;
    return json({ ok: true, cleared: true });
  }
  const capo = Math.max(0, Math.min(11, Number(b.capo) || 0));
  await sql`insert into capo_prefs (email, song_id, capo) values (${me.email}, ${b.song_id}, ${capo})
    on conflict (email, song_id) do update set capo = excluded.capo, updated_at = now()`;
  return json({ ok: true });
});
