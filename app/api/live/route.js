import { guarded, json, canEdit } from '@/lib/guard';
import { sql } from '@/lib/db';

export const GET = guarded(async () => {
  const [row] = await sql`select l.*, (select live_enabled from settings where id=1) as enabled from live_state l where id = 1`;
  return json(row || null);
});

export const POST = guarded(async (req, ctx, me) => {
  const [s] = await sql`select live_enabled from settings where id = 1`;
  if (!s?.live_enabled) return json({ error: 'Lead/Follow is turned off in Settings' }, 400);
  const b = await req.json();
  await sql`insert into live_state (id, set_id, song_id, position, key, capo, leader, updated_at)
    values (1, ${b.set_id || null}, ${b.song_id || null}, ${b.position ?? null}, ${b.key || null}, ${Number(b.capo) || 0}, ${me.userName || me.email}, now())
    on conflict (id) do update set set_id=excluded.set_id, song_id=excluded.song_id, position=excluded.position, key=excluded.key, capo=excluded.capo, leader=excluded.leader, updated_at=now()`;
  return json({ ok: true });
}, 'edit');
