import { guarded, json } from '@/lib/guard';
import { sql } from '@/lib/db';
import { notifySlack } from '@/lib/slack';

export const GET = guarded(async () => {
  const [s] = await sql`select church_name, ccli_license, live_enabled, slack_webhook from settings where id = 1`;
  return json(s);
}, 'admin');

export const PUT = guarded(async (req) => {
  const b = await req.json();
  const hook = (b.slack_webhook || '').trim();
  if (hook && !hook.startsWith('https://hooks.slack.com/')) return json({ error: 'Slack webhook should start with https://hooks.slack.com/' }, 400);
  await sql`update settings set church_name=${b.church_name || null}, ccli_license=${b.ccli_license || null}, live_enabled=${!!b.live_enabled}, slack_webhook=${hook || null} where id = 1`;
  if (b.test_slack) await notifySlack('✅ Worship Stand is connected to this channel.');
  return json({ ok: true });
}, 'admin');
