import { guarded, json } from '@/lib/guard';
import { putFile } from '@/lib/s3';

// Vercel limits request bodies to about 4.5 MB, which covers normal chord-chart PDFs.
export const POST = guarded(async (req) => {
  const form = await req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') return json({ error: 'No file' }, 400);
  if (file.type !== 'application/pdf' && !file.name?.toLowerCase().endsWith('.pdf')) return json({ error: 'PDF files only' }, 400);
  if (file.size > 4 * 1024 * 1024) return json({ error: 'PDF is over 4 MB' }, 400);
  const key = `pdfs/${crypto.randomUUID()}.pdf`;
  await putFile(key, Buffer.from(await file.arrayBuffer()), 'application/pdf');
  return json({ pdf_key: key, pdf_name: file.name });
});
