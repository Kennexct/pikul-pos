import { exportJWK, generateKeyPair } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import { CODE_MAX_ATTEMPTS } from './auth';
import { CODE_CHECKS_PER_IP, CODES_PER_EMAIL_PER_DAY, CODES_PER_EMAIL_PER_HOUR } from './codeLimits';
import { memoryRepo } from './memoryRepo';
import { passSigner } from './pass';
import { route } from './router';
import { MAX_PW_CHANGE_TRIES } from './signup';
import { signUpOrIn } from './testSignup';
import type { Deps } from './types';

/** ADR-039: limits that must hold even when requests arrive at the same time. */
const T0 = Date.UTC(2026, 11, 4, 3);
let now = T0;
let mail: { email: string; code: string }[];
let deps: Deps;

beforeEach(async () => {
  now = T0;
  mail = [];
  const kp = await generateKeyPair('ES256', { extractable: true });
  deps = {
    repo: memoryRepo(),
    mailer: { sendLoginCode: async (email, code) => void mail.push({ email, code }) },
    signer: await passSigner({ ...(await exportJWK(kp.privateKey)), kid: 't1' }),
    google: null,
    now: () => now,
    appOrigin: 'https://pikul.test',
    adminPassword: null,
    emailEnabled: true,
  };
});

let ipN = 0;
const freshIp = () => `198.51.100.${(ipN++ % 250) + 1}`;
const call = (path: string, body: unknown, ip = freshIp(), auth?: string) =>
  route(deps, 'POST', path, auth ? `Bearer ${auth}` : null, JSON.stringify(body), { ip, query: new URLSearchParams() });
const wrongFor = (code: string) => (code === '000000' ? '111111' : '000000');

describe('email code attempts', () => {
  it('parallel wrong guesses on sign-in check at most 5 against one code', async () => {
    await signUpOrIn(deps, 'a@b.co');
    await call('/api/auth/code', { email: 'a@b.co' });
    const code = mail.at(-1)!.code;
    const all = await Promise.all(Array.from({ length: 25 }, () => call('/api/auth/verify', { email: 'a@b.co', code: wrongFor(code) })));
    expect(all.filter((r) => (r.body as { error?: string }).error === 'invalid_code')).toHaveLength(CODE_MAX_ATTEMPTS);
    expect((await call('/api/auth/verify', { email: 'a@b.co', code })).status).not.toBe(200);
  });

  it('parallel wrong guesses on reset check at most 5 and leave the password alone', async () => {
    await signUpOrIn(deps, 'a@b.co');
    await call('/api/auth/code', { email: 'a@b.co' });
    const code = mail.at(-1)!.code;
    const all = await Promise.all(Array.from({ length: 25 }, () => call('/api/auth/reset', { email: 'a@b.co', code: wrongFor(code), password: 'baru-12345' })));
    expect(all.filter((r) => r.status === 200)).toHaveLength(0);
    expect(all.filter((r) => (r.body as { error?: string }).error === 'invalid_code')).toHaveLength(CODE_MAX_ATTEMPTS);
  });

  it('a right code still works after a few wrong ones', async () => {
    await signUpOrIn(deps, 'a@b.co');
    await call('/api/auth/code', { email: 'a@b.co' });
    const code = mail.at(-1)!.code;
    for (let i = 0; i < CODE_MAX_ATTEMPTS - 1; i++) await call('/api/auth/verify', { email: 'a@b.co', code: wrongFor(code) });
    expect((await call('/api/auth/verify', { email: 'a@b.co', code })).status).toBe(200);
  });
});

describe('codes per email', () => {
  it('sends 5 an hour and 10 a day, whether or not the account exists', async () => {
    await signUpOrIn(deps, 'a@b.co'); // its sign-up code counts too: move past the hour and the day so the test starts clean
    now += 24 * 60 * 60_000 + 1;
    const sent = mail.length;
    const ask = (email: string) => call('/api/auth/code', { email });
    for (let i = 0; i < CODES_PER_EMAIL_PER_HOUR; i++) {
      expect((await ask('a@b.co')).status).toBe(200);
      expect((await ask('ghost@b.co')).status).toBe(200);
      now += 61_000;
    }
    expect((await ask('a@b.co')).body).toEqual({ error: 'too_many_codes' });
    expect((await ask('ghost@b.co')).body).toEqual({ error: 'too_many_codes' });
    now += 60 * 60_000;
    for (let i = 0; i < CODES_PER_EMAIL_PER_DAY - CODES_PER_EMAIL_PER_HOUR; i++) {
      expect((await ask('a@b.co')).status).toBe(200);
      now += 61_000;
    }
    now += 60 * 60_000;
    expect((await ask('a@b.co')).body).toEqual({ error: 'too_many_codes' });
    expect(mail.length - sent).toBe(CODES_PER_EMAIL_PER_DAY);
    now += 24 * 60 * 60_000;
    expect((await ask('a@b.co')).status).toBe(200);
  });

  it('the sign-up code shares the same cap', async () => {
    const form = { email: 'new@b.co', ownerName: 'Siti' };
    for (let i = 0; i < CODES_PER_EMAIL_PER_HOUR; i++) {
      expect((await call('/api/auth/signup/code', form)).status).toBe(200);
      now += 61_000;
    }
    expect((await call('/api/auth/signup/code', form)).body).toEqual({ error: 'too_many_codes' });
  });
});

describe('code checks per network', () => {
  it('one IP gets 30 checks per 15 minutes across sign-in, reset and sign-up', async () => {
    const ip = '203.0.113.9';
    const half = CODE_CHECKS_PER_IP / 2;
    for (let i = 0; i < half; i++) await call('/api/auth/verify', { email: `x${i}@b.co`, code: '123456' }, ip);
    for (let i = 0; i < half; i++) await call('/api/auth/signup/verify', { email: `y${i}@b.co`, code: '123456' }, ip);
    expect((await call('/api/auth/reset', { email: 'z@b.co', code: '123456', password: 'baru-12345' }, ip)).body).toEqual({ error: 'locked' });
    expect((await call('/api/auth/verify', { email: 'z@b.co', code: '123456' }, '203.0.113.10')).body).toEqual({ error: 'code_expired' });
    now += 15 * 60_000 + 1;
    expect((await call('/api/auth/verify', { email: 'z@b.co', code: '123456' }, ip)).body).toEqual({ error: 'code_expired' });
  });
});

describe('change password', () => {
  it('allows 5 tries an hour per account', async () => {
    const token = ((await signUpOrIn(deps, 'a@b.co')).body as { refreshToken: string }).refreshToken;
    const tries = await Promise.all(Array.from({ length: 12 }, () => call('/api/auth/password', { current: 'salah-123', password: 'baru-12345' }, freshIp(), token)));
    expect(tries.filter((r) => (r.body as { error?: string }).error === 'wrong_password')).toHaveLength(MAX_PW_CHANGE_TRIES);
    expect((await call('/api/auth/password', { current: 'rahasia-123', password: 'baru-12345' }, freshIp(), token)).body).toEqual({ error: 'locked' });
    now += 60 * 60_000 + 1;
    expect((await call('/api/auth/password', { current: 'rahasia-123', password: 'baru-12345' }, freshIp(), token)).status).toBe(200);
  });
});
