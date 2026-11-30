import { route } from './router';
import type { Deps } from './types';

/** Test helper: signs a merchant up (or in, when the email exists) and returns the session body. Each call uses its own IP. */
let n = 0;
export async function signUpOrIn(deps: Deps, email: string, password = 'rahasia-123') {
  const ctx = () => ({ ip: `192.0.2.${(n++ % 250) + 1}`, query: new URLSearchParams() });
  const profile = { ownerName: 'Budi Santoso', storeName: `Toko ${email.split('@')[0] ?? ''}`, phone: '0812 3456 7890', city: 'Bandung' };
  let code = '';
  if (deps.emailEnabled) {
    // ADR-029: with email on, sign-up needs the mailed code; catch it on the way out.
    const mailer = deps.mailer;
    deps.mailer = { ...mailer, sendLoginCode: async (_e, c) => void (code = c) };
    await route(deps, 'POST', '/api/auth/signup/code', null, JSON.stringify({ email, password, ...profile }), ctx());
    deps.mailer = mailer;
  }
  const up = await route(deps, 'POST', '/api/auth/signup', null, JSON.stringify({ email, password, ...profile, ...(code ? { code } : {}) }), ctx());
  if (up.status === 200) return up;
  return route(deps, 'POST', '/api/auth/login', null, JSON.stringify({ email, password }), ctx());
}
