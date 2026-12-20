import { sql } from '@/lib/db';
import { canEdit } from '@/lib/guard';
import { deleteFile } from '@/lib/s3';

// Personal songs are visible only to their owner. Shared songs are visible to the whole team.
export async function loadVisibleSong(id, me) {
  const [row] = await sql`select * from songs where id = ${id}`;
  if (!row) return null;
  if (row.scope === 'personal' && row.owner_email !== me.email) return null;
  return row;
}

export function canModify(row, me) {
  if (row.scope === 'personal') return row.owner_email === me.email;
  if (canEdit(me)) return true;
  return row.status === 'requested' && row.created_by === me.email; // musicians edit their own pending requests
}

// A copied song can share a PDF with its original, so only delete the file when nothing else uses it.
export async function deletePdfIfUnused(key) {
  if (!key) return;
  const [{ n }] = await sql`select count(*)::int as n from songs where pdf_key = ${key}`;
  if (n === 0) await deleteFile(key).catch(() => {});
}
