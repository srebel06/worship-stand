import { guarded, json, canEdit } from '@/lib/guard';
import { sql } from '@/lib/db';
import { notifySlack } from '@/lib/slack';
import { loadVisibleSong, canModify, deletePdfIfUnused } from '@/lib/songAccess';
import { link, cleanTags, cleanCapo } from '@/lib/links';

export const GET = guarded(async (req, { params }, me) => {
  const { id } = await params;
  const row = await loadVisibleSong(id, me);
  if (!row) return json({ error: 'Not found' }, 404);
  // Every time the team has played it, newest first, with the key and capo used that day.
  row.key_history = await sql`select st.id as set_id, st.name, st.service_date as date, i.key, i.capo
    from set_items i join sets st on st.id = i.set_id
    where i.song_id = ${row.linked_song_id || row.id} and st.service_date is not null
    order by st.service_date desc limit 40`;
  return json(row);
});

export const PUT = guarded(async (req, { params }, me) => {
  const { id } = await params;
  const cur = await loadVisibleSong(id, me);
  if (!cur) return json({ error: 'Not found' }, 404);
  if (!canModify(cur, me)) return json({ error: 'You can’t edit this song' }, 403);
  const b = await req.json();

  // "Move to my library": a leader takes a team song out of the team library into their own.
  if (cur.scope === 'shared' && b.moveToMine) {
    if (!canEdit(me)) return json({ error: 'Leaders only' }, 403);
    const [{ n }] = await sql`select count(*)::int as n from set_items where song_id = ${id}`;
    if (n > 0) return json({ error: `This song is in ${n} setlist${n === 1 ? '' : 's'}. Remove it from ${n === 1 ? 'that set' : 'those sets'} first, or use Copy to my library.` }, 409);
    await sql`update songs set scope='personal', owner_email=${me.email}, linked_song_id=null, status='library', updated_at=now() where id=${id}`;
    return json({ ok: true });
  }

  // "Share with team": a personal song becomes a shared request (or goes straight in for leaders).
  if (cur.scope === 'personal' && b.share) {
    const status = canEdit(me) ? 'library' : 'requested';
    await sql`update songs set scope='shared', owner_email=null, linked_song_id=null, status=${status},
      requested_by=${status === 'requested' ? me.userName || me.email : null}, updated_at=now() where id=${id}`;
    if (status === 'requested') await notifySlack(`🎵 New song request: *${cur.title}* from ${me.userName || me.email}`);
    return json({ ok: true, status });
  }

  // Song notes on their own (from the song page), without touching the rest of the song.
  if (b.notesOnly) {
    await sql`update songs set notes=${String(b.notes || '').slice(0, 4000) || null}, updated_at=now() where id=${id}`;
    return json({ ok: true });
  }

  let status = cur.status;
  if (cur.scope === 'shared' && canEdit(me) && ['library', 'requested', 'declined'].includes(b.status)) status = b.status;
  await sql`update songs set title=${b.title || 'Untitled'}, artist=${b.artist || null}, ccli_number=${b.ccli_number || null}, copyright=${b.copyright || null},
    key=${b.key || 'G'}, bpm=${b.bpm || null}, time_sig=${b.time_sig || null}, kind=${b.kind === 'pdf' ? 'pdf' : 'chart'}, body=${b.body || null},
    pdf_key=${b.pdf_key || null}, pdf_name=${b.pdf_name || null}, reference_url=${b.reference_url || null}, request_note=${b.request_note || null},
    status=${status}, spotify_url=${link(b.spotify_url, 'spotify.com')}, apple_url=${link(b.apple_url, 'apple.com')}, youtube_url=${link(b.youtube_url, 'youtu')},
    tags=${cleanTags(b.tags ?? cur.tags)}, capo=${cleanCapo(b.capo ?? cur.capo)}, notes=${b.notes !== undefined ? String(b.notes || '').slice(0, 4000) || null : cur.notes}, updated_at=now() where id=${id}`;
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
