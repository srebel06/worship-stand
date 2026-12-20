import { guarded, json } from '@/lib/guard';
import { sql } from '@/lib/db';
import { notifySlack } from '@/lib/slack';

export const GET = guarded(async (req, { params }) => {
  const { id } = await params;
  const [set] = await sql`select * from sets where id = ${id}`;
  if (!set) return json({ error: 'Not found' }, 404);
  const items = await sql`select i.id, i.song_id, i.position, i.key, i.capo, i.notes, s.title, s.key as song_key, s.kind
    from set_items i join songs s on s.id = i.song_id where i.set_id = ${id} order by i.position`;
  return json({ ...set, items });
});

// Saves the set and replaces its song list in one go.
export const PUT = guarded(async (req, { params }, me) => {
  const { id } = await params;
  const b = await req.json();
  const [before] = await sql`select published from sets where id = ${id}`;
  await sql`update sets set name=${b.name || 'Untitled set'}, service_date=${b.service_date || null}, notes=${b.notes || null}, published=${!!b.published}, updated_at=now() where id=${id}`;
  if (Array.isArray(b.items)) {
    await sql`delete from set_items where set_id = ${id}`;
    const shared = new Set((await sql`select id from songs where scope = 'shared'`).map((r) => r.id));
    const items = b.items.filter((it) => shared.has(it.song_id)); // personal songs never go in team sets
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      await sql`insert into set_items (set_id, song_id, position, key, capo, notes) values (${id}, ${it.song_id}, ${i}, ${it.key || null}, ${Number(it.capo) || 0}, ${it.notes || null})`;
    }
  }
  if (b.published && !before?.published) {
    const items = await sql`select s.title, i.key from set_items i join songs s on s.id = i.song_id where i.set_id = ${id} order by i.position`;
    const list = items.map((x, n) => `${n + 1}. ${x.title}${x.key ? ' (' + x.key + ')' : ''}`).join('\n');
    await notifySlack(`📋 Setlist posted: *${b.name}*${b.service_date ? ' — ' + b.service_date : ''}\n${list}`);
  }
  return json({ ok: true });
}, 'edit');

export const DELETE = guarded(async (req, { params }) => {
  const { id } = await params;
  await sql`delete from sets where id = ${id}`;
  return json({ ok: true });
}, 'edit');
