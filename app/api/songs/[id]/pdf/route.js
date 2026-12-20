import { guarded, json } from '@/lib/guard';
import { getFile } from '@/lib/s3';
import { loadVisibleSong } from '@/lib/songAccess';

export const GET = guarded(async (req, { params }, me) => {
  const { id } = await params;
  const row = await loadVisibleSong(id, me);
  if (!row?.pdf_key) return json({ error: 'No PDF' }, 404);
  const obj = await getFile(row.pdf_key);
  return new Response(obj.Body.transformToWebStream(), {
    headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'private, max-age=3600' },
  });
});
