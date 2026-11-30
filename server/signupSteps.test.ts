import { exportJWK, generateKeyPair } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryRepo } from './memoryRepo';
import { passSigner } from './pass';
import { route } from './router';
import { SIGNUP_TICKET_TTL_MS } from './signup';
import type { Deps } from './types';

/** ADR-030: name + email → code → ticket → shop details + password; console settings and contact edits. */
const T0 = Date.UTC(2026, 10, 30, 3);
const DAY = 86_400_000;
const PASSWORD = 'admin-kata-sandi-panjang';
let now = T0;
let mail: { email: string; code: string }[];
let repo: ReturnType<typeof memoryRepo>;
let deps: Deps;

beforeEach(async () => {
  now = T0;
  mail = [];
  repo = memoryRepo();
  const kp = await generateKeyPair('ES256', { extractable: true });
  deps = {
    repo,
    mailer: { sendLoginCode: async (email, code) => void mail.push({ email, code }) },
    signer: await passSigner({ ...(await exportJWK(kp.privateKey)), kid: 't1' }),
    google: null,
    now: () => now,
    appOrigin: 'https://pikul.test',
    adminPassword: PASSWORD,
    emailEnabled: true,
  };
});

const call = (method: string, path: string, body?: unknown, auth?: string) =>
  route(deps, method, path, auth ? `Bearer ${auth}` : null, body === undefined ? '' : JSON.stringify(body), { ip: '10.0.0.9', query: new URLSearchParams() });
const start = { ownerName: 'Siti Aminah', email: 'siti@warung.id' };
const shop = { storeName: 'Warung Siti', phone: '0812 3456 7890', address: 'Jl. Melati No. 5, Depok', password: 'rahasia-123' };
const ticketFor = async () => {
  await call('POST', '/api/auth/signup/code', start);
  const r = await call('POST', '/api/auth/signup/verify', { email: start.email, code: mail.at(-1)!.code });
  expect(r.status).toBe(200);
  return (r.body as { ticket: string; expiresAt: number }).ticket;
};
const adminToken = async () => ((await call('POST', '/api/admin/login', { password: PASSWORD })).body as { token: string }).token;

describe('step-by-step sign-up (ADR-030)', () => {
  it('needs only name and email for the code, then makes the account with the ticket and shop details', async () => {
    expect((await call('POST', '/api/auth/signup/code', start)).status).toBe(200);
    const wrong = mail[0]!.code === '000000' ? '111111' : '000000';
    expect((await call('POST', '/api/auth/signup/verify', { email: start.email, code: wrong })).body).toEqual({ error: 'invalid_code' });
    const v = await call('POST', '/api/auth/signup/verify', { email: start.email, code: mail[0]!.code });
    const { ticket, expiresAt } = v.body as { ticket: string; expiresAt: number };
    expect(ticket).toMatch(/^[0-9a-f]{64}$/);
    expect(expiresAt).toBe(T0 + SIGNUP_TICKET_TTL_MS);
    expect(repo.accounts.size).toBe(0); // no account until step 3

    now += 5 * 3_600_000; // closed the tab, came back later the same day
    const r = await call('POST', '/api/auth/signup', { ...start, ...shop, ticket });
    expect(r.status).toBe(200);
    expect([...repo.accounts.values()][0]).toMatchObject({ ownerName: 'Siti Aminah', storeName: 'Warung Siti', phone: '6281234567890', address: 'Jl. Melati No. 5, Depok', city: '' });
    // The ticket is used up.
    expect((await call('POST', '/api/auth/signup', { ...start, ...shop, ticket })).body).toEqual({ error: 'email_taken' });
  });

  it('refuses a wrong or expired ticket and makes no account', async () => {
    const ticket = await ticketFor();
    expect((await call('POST', '/api/auth/signup', { ...start, ...shop, ticket: 'f'.repeat(64) })).body).toEqual({ error: 'ticket_expired' });
    expect((await call('POST', '/api/auth/signup', { ...start, ...shop, email: 'lain@warung.id', ticket })).body).toEqual({ error: 'ticket_expired' });
    now += SIGNUP_TICKET_TTL_MS + 1;
    expect((await call('POST', '/api/auth/signup', { ...start, ...shop, ticket })).body).toEqual({ error: 'ticket_expired' });
    expect(repo.accounts.size).toBe(0);
  });

  it('keeps the address optional and checks its length', async () => {
    const ticket = await ticketFor();
    expect((await call('POST', '/api/auth/signup', { ...start, ...shop, address: 'x'.repeat(201), ticket })).body).toEqual({ error: 'invalid_address' });
    expect((await call('POST', '/api/auth/signup', { ...start, ...shop, address: '', ticket })).status).toBe(200);
  });

  it('hands the sign-up phone and address to the first device (Settings → Profil toko)', async () => {
    const r = await call('POST', '/api/auth/signup', { ...start, ...shop, ticket: await ticketFor() });
    const store = await call('GET', '/api/sync/store', undefined, (r.body as { refreshToken: string }).refreshToken);
    expect((store.body as { profile: unknown }).profile).toEqual({ storeName: 'Warung Siti', phone: '6281234567890', address: 'Jl. Melati No. 5, Depok' });
  });
});

describe('free trial length (ADR-030)', () => {
  it('uses the admin setting for new sign-ups, the landing page and the sign-up page', async () => {
    const admin = await adminToken();
    expect((await call('GET', '/api/admin/settings', undefined, admin)).body).toMatchObject({ trialDays: 14, defaultTrialDays: 14 });
    expect((await call('POST', '/api/admin/settings', { trialDays: 0 }, admin)).body).toEqual({ error: 'invalid_trial_days' });
    expect((await call('POST', '/api/admin/settings', { trialDays: 91 }, admin)).body).toEqual({ error: 'invalid_trial_days' });
    const saved = await call('POST', '/api/admin/settings', { trialDays: 7 }, admin);
    expect(saved).toMatchObject({ status: 200, purgePublic: true });
    expect(repo.audit.at(-1)).toMatchObject({ action: 'settings.trial_days', detail: { from: 14, to: 7 } });
    expect((await call('GET', '/api/auth/options')).body).toMatchObject({ trialDays: 7 });
    expect((await call('GET', '/api/public/landing')).body).toMatchObject({ trialDays: 7 });
    await call('POST', '/api/auth/signup', { ...start, ...shop, ticket: await ticketFor() });
    expect([...repo.accounts.values()][0]!.trialEndsAt).toBe(T0 + 7 * DAY);
  });

  it('is admin only', async () => {
    expect((await call('POST', '/api/admin/settings', { trialDays: 7 })).status).toBe(401);
  });
});

describe('admin edits a merchant (ADR-030)', () => {
  let admin = '';
  let id = '';
  beforeEach(async () => {
    const r = await call('POST', '/api/auth/signup', { ...start, ...shop, ticket: await ticketFor() });
    expect(r.status).toBe(200);
    id = [...repo.accounts.keys()][0]!;
    admin = await adminToken();
  });

  it('changes email and WhatsApp; the new email signs in, a taken one is refused', async () => {
    const r = await call('POST', `/api/admin/merchants/${id}/contact`, { email: 'Baru@Warung.id', phone: '+62 813-1111-2222' }, admin);
    expect(r.body).toEqual({ email: 'baru@warung.id', phone: '6281311112222' });
    expect((await call('POST', '/api/auth/login', { email: 'baru@warung.id', password: 'rahasia-123' })).status).toBe(200);
    expect((await call('POST', '/api/auth/login', { email: 'siti@warung.id', password: 'rahasia-123' })).status).toBe(401);
    const detail = (await call('GET', `/api/admin/merchants/${id}`, undefined, admin)).body as { merchant: { email: string; phone: string } };
    expect(detail.merchant).toMatchObject({ email: 'baru@warung.id', phone: '6281311112222' });
    expect(repo.audit.at(-1)).toMatchObject({ action: 'merchant.contact', target: id });

    repo.accounts.set('other', { ...repo.accounts.get(id)!, id: 'other', email: 'lain@warung.id' });
    expect((await call('POST', `/api/admin/merchants/${id}/contact`, { email: 'lain@warung.id', phone: '0813 1111 2222' }, admin)).body).toEqual({ error: 'email_taken' });
    expect((await call('POST', `/api/admin/merchants/${id}/contact`, { email: 'x@y.id', phone: '12' }, admin)).body).toEqual({ error: 'invalid_phone' });
  });

  it('sets the trial end to a date, shorter or longer, with a reason', async () => {
    expect((await call('POST', `/api/admin/merchants/${id}/grants`, { endsOn: '2026-12-03', reason: '' }, admin)).body).toEqual({ error: 'invalid_reason' });
    expect((await call('POST', `/api/admin/merchants/${id}/grants`, { endsOn: '2026-11-01', reason: 'x' }, admin)).body).toEqual({ error: 'invalid_trial_end' });
    const short = await call('POST', `/api/admin/merchants/${id}/grants`, { endsOn: '2026-12-03', reason: 'Masa coba 7 hari' }, admin);
    expect(short.status).toBe(200);
    expect(repo.accounts.get(id)!.trialEndsAt).toBe(Date.parse('2026-12-03T23:59:59.999+07:00'));
    expect((short.body as { grant: { days: number } }).grant.days).toBeLessThan(0);
    await call('POST', `/api/admin/merchants/${id}/grants`, { endsOn: '2027-01-31', reason: 'Pameran UMKM' }, admin);
    expect(repo.accounts.get(id)!.trialEndsAt).toBe(Date.parse('2027-01-31T23:59:59.999+07:00'));
    // Adding days still works as before.
    expect((await call('POST', `/api/admin/merchants/${id}/grants`, { days: 3, reason: 'Bonus' }, admin)).status).toBe(200);
  });
});
