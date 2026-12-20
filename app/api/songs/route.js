import { guarded, json, canEdit } from '@/lib/guard';
import { sql } from '@/lib/db';
import { notifySlack } from '@/lib/slack';

const COLS = (r) => r; // rows already shaped by select

export const GET = guarded(async () => {
  const rows = await sql`select id, title, artist, ccli_number, copyright, key, bpm, time_sig, kind, pdf_name, status, requested_by, request_note, reference_url, updated_at from songs where status <> 'declined' or updated_at > now() - interval '30 days' order by lower(title)`;
  return json(rows.map(COLS));
});

// Leaders add straight to the library; musicians' songs go to the "new songs" request list.
export const POST = guarded(async (req, ctx, me) => {
  const b = await req.json();
  const status = canEdit(me) && b.status !== 'requested' ? 'library' : 'requested';
  const [row] = await sql`
    insert into songs (title, artist, ccli_number, copyright, key, bpm, time_sig, kind, body, pdf_key, pdf_name, created_by, status, requested_by, request_note, reference_url)
    values (${b.title || 'Untitled'}, ${b.artist || null}, ${b.ccli_number || null}, ${b.copyright || null}, ${b.key || 'G'}, ${b.bpm || null}, ${b.time_sig || null},
            ${b.kind === 'pdf' ? 'pdf' : 'chart'}, ${b.body || null}, ${b.pdf_key || null}, ${b.pdf_name || null}, ${me.email},
            ${status}, ${status === 'requested' ? me.userName || me.email : null}, ${b.request_note || null}, ${b.reference_url || null})
    returning id, status`;
  if (status === 'requested') {
    await notifySlack(`🎵 New song request: *${b.title || 'Untitled'}*${b.artist ? ' — ' + b.artist : ''} from ${me.userName || me.email}${b.request_note ? '\n> ' + b.request_note : ''}`);
  }
  return json(row, 201);
});
