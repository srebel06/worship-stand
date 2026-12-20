import { guarded } from '@/lib/guard';
import { sql } from '@/lib/db';

// CCLI usage report: how many times each song appeared in a set with a service date in range.
export const GET = guarded(async (req) => {
  const u = new URL(req.url);
  const from = u.searchParams.get('from') || '1900-01-01';
  const to = u.searchParams.get('to') || '2999-12-31';
  const rows = await sql`select s.title, s.artist, s.ccli_number, count(*)::int as times, min(st.service_date) as first_used, max(st.service_date) as last_used
    from set_items i join sets st on st.id = i.set_id join songs s on s.id = i.song_id
    where st.service_date between ${from} and ${to}
    group by s.id order by times desc, s.title`;
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['Title,Author,CCLI Song #,Times Used,First Used,Last Used', ...rows.map((r) => [r.title, r.artist, r.ccli_number, r.times, r.first_used?.toISOString?.().slice(0, 10) ?? r.first_used, r.last_used?.toISOString?.().slice(0, 10) ?? r.last_used].map(q).join(','))].join('\n');
  if (u.searchParams.get('format') === 'json') return Response.json(rows);
  return new Response(csv, { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="ccli-usage-${from}-to-${to}.csv"` } });
}, 'edit');
