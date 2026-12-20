import { guarded, json, canEdit } from '@/lib/guard';
import { sql } from '@/lib/db';
import { deleteFile } from '@/lib/s3';

export const GET = guarded(async (req, { params }) => {
  const { id } = await params;
  const [row] = await sql`select * from songs where id = ${id}`;
  return row ? json(row) : json({ error: 'Not found' }, 404);
});

export const PUT = guarded(async (req, { params }, me) => {
  const { id } = await params;
  const [cur] = await sql`select created_by, status from songs where id = ${id}`;
  if (!cur) return json({ error: 'Not found' }, 404);
  // Musicians may edit only their own pending requests.
  if (!canEdit(me) && !(cur.status === 'requested' && cur.created_by === me.email)) return json({ error: 'Leaders only' }, 403);
  const b = await req.json();
  const status = canEdit(me) && ['library', 'requested', 'declined'].includes(b.status) ? b.status : cur.status;
  await sql`update songs set title=${b.title || 'Untitled'}, artist=${b.artist || null}, ccli_number=${b.ccli_number || null}, copyright=${b.copyright || null},
    key=${b.key || 'G'}, bpm=${b.bpm || null}, time_sig=${b.time_sig || null}, kind=${b.kind === 'pdf' ? 'pdf' : 'chart'}, body=${b.body || null},
    pdf_key=${b.pdf_key || null}, pdf_name=${b.pdf_name || null}, reference_url=${b.reference_url || null}, request_note=${b.request_note || null},
    status=${status}, updated_at=now() where id=${id}`;
  return json({ ok: true });
});

export const DELETE = guarded(async (req, { params }) => {
  const { id } = await params;
  const [row] = await sql`delete from songs where id = ${id} returning pdf_key`;
  if (row?.pdf_key) await deleteFile(row.pdf_key).catch(() => {});
  return json({ ok: true });
}, 'edit');
