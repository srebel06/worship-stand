// Creates a sign-in account for someone an admin added to the team.
// Public sign-up is turned off in Neon Auth, so this is the only way accounts get made.
// Needs NEON_API_KEY (a key limited to this project) in the site's environment.
const PROJECT = process.env.NEON_PROJECT_ID || 'old-dream-36512598';
const BRANCH = process.env.NEON_BRANCH_ID || 'br-nameless-darkness-bnyw61op';

export async function ensureAuthUser(email, name) {
  const key = process.env.NEON_API_KEY;
  if (!key) return { ok: false, reason: 'no-key' };
  const res = await fetch(`https://console.neon.tech/api/v2/projects/${PROJECT}/branches/${BRANCH}/auth/users`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(name ? { email, name } : { email }),
  });
  if (res.ok) return { ok: true, created: true };
  const text = await res.text().catch(() => '');
  if (res.status === 409 || /exist/i.test(text)) return { ok: true, created: false };
  console.error('[invite] Neon create user failed', res.status, text.slice(0, 200));
  return { ok: false, reason: 'api', status: res.status };
}
