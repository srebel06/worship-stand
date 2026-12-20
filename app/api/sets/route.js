import { guarded, json } from '@/lib/guard';
import { sql } from '@/lib/db';

export const GET = guarded(async () => {
  const rows = await sql`select s.id, s.name, s.service_date, s.published, count(i.id)::int as songs
    from sets s left join set_items i on i.set_id = s.id group by s.id order by s.service_date desc nulls last, s.name`;
  return json(rows);
});

export const POST = guarded(async (req, ctx, me) => {
  const b = await req.json();
  const [row] = await sql`insert into sets (name, service_date, created_by) values (${b.name || 'Sunday service'}, ${b.service_date || null}, ${me.email}) returning id`;
  return json(row, 201);
}, 'edit');
