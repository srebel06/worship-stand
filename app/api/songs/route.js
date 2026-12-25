import { guarded, json, canEdit } from '@/lib/guard';
import { sql } from '@/lib/db';
import { notifySlack } from '@/lib/slack';
import { link, cleanTags, cleanCapo } from '@/lib/links';

export const GET = guarded(async (req, ctx, me) => {
  const rows = await sql`
    select id, title, artist, ccli_number, copyright, key, bpm, time_sig, kind, pdf_name, status, requested_by, request_note, reference_url,
           scope, linked_song_id, tags, capo, (body is not null and body <> '') as has_body, (pdf_key is not null) as has_pdf, updated_at,
           (select count(*)::int from set_items i where i.song_id = songs.id) as set_count,
           coalesce((select json_agg(json_build_object('date', st.service_date, 'set_id', st.id, 'name', st.name) order by st.service_date)
                     from set_items i join sets st on st.id = i.set_id
                     where i.song_id = songs.id and st.service_date between current_date - 60 and current_date + 120), '[]') as recent_uses,
           (select json_build_object('key', i.key, 'capo', i.capo, 'date', st.service_date, 'name', st.name, 'set_id', st.id)
              from set_items i join sets st on st.id = i.set_id
             where i.song_id = coalesce(songs.linked_song_id, songs.id) and st.service_date <= current_date
             order by st.service_date desc limit 1) as last_use
    from songs
    where (scope = 'shared' and (status <> 'declined' or updated_at > now() - interval '30 days'))
       or (scope = 'personal' and owner_email = ${me.email})
    order by lower(title)`;
  return json(rows);
});

// Personal songs go to the person's own library. Shared songs: leaders add straight to the
// team library; musicians' songs go to the "New songs" request list.
export const POST = guarded(async (req, ctx, me) => {
  const b = await req.json();
  const personal = b.scope === 'personal';
  const status = personal ? 'library' : canEdit(me) && b.status !== 'requested' ? 'library' : 'requested';
  let linked = null;
  if (b.linked_song_id) {
    const [src] = await sql`select id from songs where id = ${b.linked_song_id} and scope = 'shared'`;
    linked = src?.id || null;
  }
  const [row] = await sql`
    insert into songs (title, artist, ccli_number, copyright, key, bpm, time_sig, kind, body, pdf_key, pdf_name, created_by, status, requested_by,
                       request_note, reference_url, scope, owner_email, linked_song_id, spotify_url, apple_url, youtube_url, tags, capo)
    values (${b.title || 'Untitled'}, ${b.artist || null}, ${b.ccli_number || null}, ${b.copyright || null}, ${b.key || 'G'}, ${b.bpm || null}, ${b.time_sig || null},
            ${b.kind === 'pdf' ? 'pdf' : 'chart'}, ${b.body || null}, ${b.pdf_key || null}, ${b.pdf_name || null}, ${me.email},
            ${status}, ${status === 'requested' ? me.userName || me.email : null}, ${b.request_note || null}, ${b.reference_url || null},
            ${personal ? 'personal' : 'shared'}, ${personal ? me.email : null}, ${personal ? linked : null},
            ${link(b.spotify_url, 'spotify.com')}, ${link(b.apple_url, 'apple.com')}, ${link(b.youtube_url, 'youtu')}, ${cleanTags(b.tags)}, ${cleanCapo(b.capo)})
    returning id, status, scope`;
  if (status === 'requested') {
    await notifySlack(`🎵 New song request: *${b.title || 'Untitled'}*${b.artist ? ' — ' + b.artist : ''} from ${me.userName || me.email}${b.request_note ? '\n> ' + b.request_note : ''}`);
  }
  return json(row, 201);
});
