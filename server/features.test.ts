import { decodeJwt, exportJWK, generateKeyPair } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Payment } from './adminTypes';
import { checkPlanFeatures, enabledFeatures, paidPlanId, readPlanFeatures } from './features';
import { jakartaDate } from './ledger';
import { memoryRepo } from './memoryRepo';
import { passSigner } from './pass';
import { route } from './router';
import { signUpOrIn } from './testSignup';
import { DAY_MS, type Deps } from './types';

const T0 = Date.UTC(2026, 11, 18, 3);
const PASSWORD = 'pikul-rahasia-123';
let now = T0;
let repo: ReturnType<typeof memoryRepo>;
let deps: Deps;

beforeEach(async () => {
  now = T0;
  repo = memoryRepo();
  const kp = await generateKeyPair('ES256', { extractable: true });
  deps = {
    repo,
    mailer: { sendLoginCode: async () => undefined },
    signer: await passSigner({ ...(await exportJWK(kp.privateKey)), kid: 't1' }),
    google: null,
    now: () => now,
    appOrigin: 'https://pikul.test',
    adminPassword: PASSWORD,
    emailEnabled: true,
  };
});

const call = (method: string, path: string, body?: unknown, auth?: string) =>
  route(deps, method, path, auth ? `Bearer ${auth}` : null, body === undefined ? '' : JSON.stringify(body), { ip: '10.0.0.1', query: new URLSearchParams() });
const adminToken = async () => ((await call('POST', '/api/admin/login', { password: PASSWORD })).body as { token: string }).token;
const featuresOf = (body: unknown) => decodeJwt((body as { pass: string }).pass).features;
const pay = (over: Partial<Payment>): Payment => ({
  id: 'p',
  accountId: 'a',
  planId: 'monthly',
  amount: 1,
  days: 30,
  method: 'transfer',
  reference: '',
  paidOn: '2026-12-01',
  note: '',
  startsAt: 0,
  endsAt: 0,
  prevPaidUntil: null,
  recordedAt: 0,
  recordedBy: '',
  cancelledAt: null,
  cancelReason: null,
  ...over,
});

describe('plan features map (ADR-040)', () => {
  it('accepts slugs, known features and booleans only', () => {
    expect(checkPlanFeatures({ trial: { stock: false }, monthly: {} })).toEqual({ trial: { stock: false }, monthly: {} });
    expect(checkPlanFeatures({ trial: { kitchen: true } })).toBeNull();
    expect(checkPlanFeatures({ trial: { stock: 'no' } })).toBeNull();
    expect(checkPlanFeatures({ 'Bad Key': {} })).toBeNull();
    expect(checkPlanFeatures([])).toBeNull();
  });
  it('reads a broken stored value as "everything on"', () => {
    expect(readPlanFeatures('x')).toEqual({});
    expect(readPlanFeatures({ trial: { stock: 'x', kitchen: false } })).toEqual({ trial: {} });
    expect(enabledFeatures({}, 'trial')).toEqual(['stock']);
    expect(enabledFeatures({ trial: { stock: false } }, 'trial')).toEqual([]);
    expect(enabledFeatures({ trial: { stock: false } }, null)).toEqual(['stock']);
  });
  it('picks the plan of the payment covering now, else the newest, ignoring cancelled ones', () => {
    const list = [
      pay({ planId: 'monthly', startsAt: 0, endsAt: 100 }),
      pay({ planId: 'yearly', startsAt: 100, endsAt: 400 }),
      pay({ planId: 'semester', startsAt: 0, endsAt: 900, cancelledAt: 5 }),
    ];
    expect(paidPlanId(list, 50)).toBe('monthly');
    expect(paidPlanId(list, 150)).toBe('yearly');
    expect(paidPlanId(list, 999)).toBe('yearly');
    expect(paidPlanId([pay({ planId: null, startsAt: 0, endsAt: 100 })], 50)).toBeNull();
    expect(paidPlanId([], 50)).toBeNull();
  });
});

describe('features in the pass (ADR-040)', () => {
  it('trial and paid accounts get their plan features; the admin save is audited', async () => {
    const res = await signUpOrIn(deps, 'sari@warung.id');
    const refreshToken = (res.body as { refreshToken: string }).refreshToken;
    expect(featuresOf(res.body)).toEqual(['stock']);

    const admin = await adminToken();
    expect((await call('POST', '/api/admin/settings', { planFeatures: { trial: { stock: 'off' } } }, admin)).status).toBe(400);
    const saved = await call('POST', '/api/admin/settings', { planFeatures: { trial: { stock: false }, monthly: { stock: true } } }, admin);
    expect(saved.status).toBe(200);
    expect(repo.audit.at(-1)).toMatchObject({ action: 'settings.plan_features' });
    expect((await call('GET', '/api/admin/settings', undefined, admin)).body).toMatchObject({ features: ['stock'], planFeatures: { trial: { stock: false } } });

    const trialRefresh = await call('POST', '/api/auth/refresh', { refreshToken });
    expect(featuresOf(trialRefresh.body)).toEqual([]);
    expect((trialRefresh.body as { account: { features: string[] } }).account.features).toEqual([]);

    const id = [...repo.accounts.values()].find((a) => a.email === 'sari@warung.id')!.id;
    const payment = { planId: 'monthly', amount: 49_000, days: 30, method: 'transfer', reference: 'BCA', paidOn: jakartaDate(now), note: '' };
    expect((await call('POST', `/api/admin/merchants/${id}/payments`, payment, admin)).status).toBe(200);
    now = T0 + 20 * DAY_MS; // past the trial, inside the paid month
    const next = (trialRefresh.body as { refreshToken: string }).refreshToken;
    expect(featuresOf((await call('POST', '/api/auth/refresh', { refreshToken: next })).body)).toEqual(['stock']);
  });
  it('signs in with every feature on when the setting cannot be read', async () => {
    repo.getSetting = async () => {
      throw new Error('db down');
    };
    expect(featuresOf((await signUpOrIn(deps, 'eko@warung.id')).body)).toEqual(['stock']);
  });
});
