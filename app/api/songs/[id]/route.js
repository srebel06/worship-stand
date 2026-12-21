import { guarded, json, canEdit } from '@/lib/guard';
import { sql } from '@/lib/db';
import { notifySlack } from '@/lib/slack';
import { loadVisibleSong, canModify, deletePdfIfUnused } from '@/lib/songAccess';
import { link, cleanTags, cleanCapo } from '@/lib/links';

export const GET = guarded(async (req, { params }, me) => {
  const { id } = await params;
  const row = await loadVisibleSong(id, me);
  return row ? json(row) : json({ error: 'Not found' }, 404);
});

export const PUT = guarded(async (req, { params }, me) => {
  const { id } = await params;
  const cur = await loadVisibleSong(id, me);
  if (!cur) return json({ error: 'Not found' }, 404);
  if (!canModify(cur, me)) return json({ error: 'You can’t edit this song' }, 403);
  const b = await req.json();

  // "Share with team": a personal song becomes a shared request (or goes straight in for leaders).
  if (cur.scope === 'personal' && b.share) {
    const status = canEdit(me) ? 'library' : 'requested';
    await sql`update songs set scope='shared', owner_email=null, linked_song_id=null, status=${status},
      requested_by=${status === 'requested' ? me.userName || me.email : null}, updated_at=now() where id=${id}`;
    if (status === 'requested') await notifySlack(`🎵 New song request: *${cur.title}* from ${me.userName || me.email}`);
    return json({ ok: true, status });
  }

  let status = cur.status;
  if (cur.scope === 'shared' && canEdit(me) && ['library', 'requested', 'declined'].includes(b.status)) status = b.status;
  await sql`update songs set title=${b.title || 'Untitled'}, artist=${b.artist || null}, ccli_number=${b.ccli_number || null}, copyright=${b.copyright || null},
    key=${b.key || 'G'}, bpm=${b.bpm || null}, time_sig=${b.time_sig || null}, kind=${b.kind === 'pdf' ? 'pdf' : 'chart'}, body=${b.body || null},
    pdf_key=${b.pdf_key || null}, pdf_name=${b.pdf_name || null}, reference_url=${b.reference_url || null}, request_note=${b.request_note || null},
    status=${status}, spotify_url=${link(b.spotify_url, 'spotify.com')}, apple_url=${link(b.apple_url, 'apple.com')}, youtube_url=${link(b.youtube_url, 'youtu')},
    tags=${cleanTags(b.tags ?? cur.tags)}, capo=${cleanCapo(b.capo ?? cur.capo)}, updated_at=now() where id=${id}`;
  if (cur.pdf_key && b.pdf_key !== cur.pdf_key) await deletePdfIfUnused(cur.pdf_key);
  return json({ ok: true });
});

export const DELETE = guarded(async (req, { params }, me) => {
  const { id } = await params;
  const cur = await loadVisibleSong(id, me);
  if (!cur) return json({ error: 'Not found' }, 404);
  const allowed = cur.scope === 'personal' ? cur.owner_email === me.email : canEdit(me);
  if (!allowed) return json({ error: 'Leaders only' }, 403);
  await sql`delete from songs where id = ${id}`;
  await deletePdfIfUnused(cur.pdf_key);
  return json({ ok: true });
});
