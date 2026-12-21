import { createNeonAuth } from '@neon/auth/next/server';

// Created on first use (at request time), so `next build` never needs the secrets.
let instance;
export function getAuth() {
  if (!instance) {
    instance = createNeonAuth({
      baseUrl: process.env.NEON_AUTH_BASE_URL,
      cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET },
    });
  }
  return instance;
}

export const auth = new Proxy({}, {
  get(_t, prop) {
    const a = getAuth();
    const v = a[prop];
    return typeof v === 'function' ? v.bind(a) : v;
  },
});
