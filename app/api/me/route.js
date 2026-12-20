import { guarded, json } from '@/lib/guard';
import { sql } from '@/lib/db';
export const GET = guarded(async (req, ctx, me) => {
  const [s] = await sql`select church_name, ccli_license, live_enabled, (slack_webhook is not null and slack_webhook <> '') as slack_on from settings where id = 1`;
  return json({ me, settings: s });
});
