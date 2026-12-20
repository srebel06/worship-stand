import { guarded, json } from '@/lib/guard';
import { sql } from '@/lib/db';
import { getFile } from '@/lib/s3';

export const GET = guarded(async (req, { params }) => {
  const { id } = await params;
  const [row] = await sql`select pdf_key, pdf_name from songs where id = ${id}`;
  if (!row?.pdf_key) return json({ error: 'No PDF' }, 404);
  const obj = await getFile(row.pdf_key);
  return new Response(obj.Body.transformToWebStream(), {
    headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, max-age=3600' },
  });
});
