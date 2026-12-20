import { sql } from '@/lib/db';

// Posts to the Slack incoming webhook saved in Settings. Never throws.
export async function notifySlack(text) {
  try {
    const [s] = await sql`select slack_webhook from settings where id = 1`;
    const url = s?.slack_webhook || process.env.SLACK_WEBHOOK_URL;
    if (!url || !url.startsWith('https://hooks.slack.com/')) return;
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
  } catch (e) {
    console.warn('Slack notify failed', e.message);
  }
}
