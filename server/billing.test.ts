import { generateKeyPair, exportJWK } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import { paymentIdFor } from './billing';
import { sha512 } from './crypto';
import { memoryRepo } from './memoryRepo';
import type { Midtrans, MidtransStatus, SnapRequest } from './midtrans';
import { paymentKind, isProduction, isProductionKey } from './midtrans';
import { passSigner } from './pass';
import { route } from './router';
import { signUpOrIn } from './testSignup';
import { DAY_MS, type Deps } from './types';

const T0 = Date.UTC(2026, 11, 1, 3);
const KEY = 'SB-Mid-server-test';
let now = T0;
let repo: ReturnType<typeof memoryRepo>;
let deps: Deps;
let snaps: SnapRequest[];
let remote: Map<string, MidtransStatus>;
let snapFails = false;

beforeEach(async () => {
  now = T0;
  repo = memoryRepo();
  snaps = [];
  remote = new Map();
  snapFails = false;
  const kp = await generateKeyPair('ES256', { extractable: true });
  const midtrans: Midtrans = {
    serverKey: KEY,
    production: false,
    async createSnap(r) {
      if (snapFails) throw new Error('midtrans_snap_500');
      snaps.push(r);
      return { token: 't', redirectUrl: `https://app.sandbox.midtrans.com/snap/v4/redirection/${r.orderId}` };
    },
    getStatus: async (id) => remote.get(id) ?? null,
  };
  deps = {
    repo,
    mailer: { sendLoginCode: async () => undefined },
    signer: await passSigner({ ...(await exportJWK(kp.privateKey)), kid: 't1' }),
    google: null,
    now: () => now,
    appOrigin: 'https://www.pikulpos.site',
    adminPassword: null,
    emailEnabled: true,
    midtrans,
  };
});

const call = (method: string, path: string, body?: unknown, auth?: string) => route(deps, method, path, auth ? `Bearer ${auth}` : null, body === undefined ? '' : JSON.stringify(body));
const signIn = async (email = 'sari@warung.id') => (await signUpOrIn(deps, email)).body as { refreshToken: string; account: { id: string } };
const accountOf = async (email = 'sari@warung.id') => (await repo.findAccountByEmail(email))!;

async function notify(orderId: string, amount: number, status: string, extra: Record<string, unknown> = {}) {
  const gross = `${amount}.00`;
  const status_code = status === 'settlement' ? '200' : '201';
  return call('POST', '/api/billing/midtrans/notify', {
    order_id: orderId,
    status_code,
    gross_amount: gross,
    transaction_status: status,
    payment_type: 'qris',
    signature_key: await sha512(orderId + status_code + gross + KEY),
    ...extra,
  });
}

async function start(token: string, planId = 'monthly') {
  const r = await call('POST', '/api/billing/checkout', { planId }, token);
  return r as { status: number; body: { orderId: string; redirectUrl: string; error?: string } };
}

describe('Midtrans checkout (ADR-031)', () => {
  it('starts a Snap payment at the server price and finishes back on Langganan', async () => {
    const s = await signIn();
    const r = await start(s.refreshToken, 'semester');
    expect(r.status).toBe(200);
    expect(r.body.orderId).toMatch(/^PKL-[0-9A-Z]+-[0-9A-F]{8}$/);
    expect(snaps[0]).toMatchObject({ amount: 390_000, itemId: 'semester', email: 'sari@warung.id', finishUrl: `https://www.pikulpos.site/app/pengaturan?tab=subscription&bayar=${r.body.orderId}` });
    expect(repo.checkouts.get(r.body.orderId)).toMatchObject({ status: 'pending', amount: 390_000, days: 180 });
  });

  it('refuses unknown or hidden plans, signed-out users, and reuses an open checkout for the same plan', async () => {
    const s = await signIn();
    expect((await start(s.refreshToken, 'lifetime')).body).toEqual({ error: 'invalid_plan' });
    expect((await call('POST', '/api/billing/checkout', { planId: 'monthly' })).status).toBe(401);
    const a = await start(s.refreshToken);
    now += HOUR;
    const b = await start(s.refreshToken);
    expect(b.body.orderId).toBe(a.body.orderId);
    expect(snaps).toHaveLength(1);
    now += 13 * HOUR;
    expect((await start(s.refreshToken)).body.orderId).not.toBe(a.body.orderId);
  });

  it('a Snap failure gives no link and stores nothing', async () => {
    const s = await signIn();
    snapFails = true;
    expect(await start(s.refreshToken)).toMatchObject({ status: 502, body: { error: 'payment_unavailable' } });
    expect(repo.checkouts.size).toBe(0);
  });

  it('a paid notification extends from the trial end, lands in the ledger once, and the pass says paid', async () => {
    const s = await signIn();
    const { orderId } = (await start(s.refreshToken, 'yearly')).body;
    expect((await notify(orderId, 650_000, 'pending')).status).toBe(200);
    expect((await accountOf()).paidUntil).toBeNull();
    now += DAY_MS;
    expect((await notify(orderId, 650_000, 'settlement')).status).toBe(200);
    expect((await notify(orderId, 650_000, 'settlement')).status).toBe(200); // Midtrans retries
    const a = await accountOf();
    expect(a.paidUntil).toBe(T0 + 14 * DAY_MS + 365 * DAY_MS);
    const ledger = await repo.listPayments({ accountId: a.id, limit: 10 });
    expect(ledger).toHaveLength(1);
    expect(ledger[0]).toMatchObject({ id: await paymentIdFor(orderId), amount: 650_000, days: 365, method: 'qris', reference: orderId, recordedBy: 'midtrans', planId: 'yearly' });
    expect(repo.checkouts.get(orderId)?.status).toBe('paid');
    const ov = (await call('GET', '/api/billing', undefined, s.refreshToken)).body as { account: { plan: string }; onlinePayment: boolean; payments: { amount: number; planName: string }[] };
    expect(ov).toMatchObject({ account: { plan: 'paid' }, onlinePayment: true, payments: [{ amount: 650_000, planName: 'Tahunan' }] });
    expect((await notify(orderId, 650_000, 'expire')).status).toBe(200);
    expect(repo.checkouts.get(orderId)?.status).toBe('paid'); // never reverts
  });

  it('refuses a bad signature or a changed amount, and ignores unknown orders (dashboard test)', async () => {
    const s = await signIn();
    const { orderId } = (await start(s.refreshToken)).body;
    expect((await notify(orderId, 75_000, 'settlement', { signature_key: 'ab'.repeat(64) })).status).toBe(403);
    expect((await notify(orderId, 1_000, 'settlement')).status).toBe(400);
    expect((await accountOf()).paidUntil).toBeNull();
    expect((await notify('payment_notif_test_G123', 10_000, 'settlement')).body).toMatchObject({ ignored: 'unknown_order' });
    expect((await notify('payment_notif_test_G124', 10_000, 'settlement', { signature_key: 'x' })).status).toBe(200); // dashboard test, any key
  });

  it('a notification with an unexpected signature is confirmed with the status API instead', async () => {
    const s = await signIn();
    const { orderId } = (await start(s.refreshToken)).body;
    remote.set(orderId, { transactionStatus: 'settlement', fraudStatus: null, grossAmount: 75_000, paymentType: 'qris' });
    const r = await notify(orderId, 75_000, 'settlement', { signature_key: 'cd'.repeat(64) });
    expect(r).toMatchObject({ status: 200, body: { verified: 'status_api' } });
    expect((await accountOf()).paidUntil).toBe(T0 + 44 * DAY_MS);
  });

  it('marks failed and expired orders without touching the account', async () => {
    const s = await signIn();
    const a = (await start(s.refreshToken)).body.orderId;
    await notify(a, 75_000, 'deny');
    expect(repo.checkouts.get(a)?.status).toBe('failed');
    now += 13 * HOUR;
    const b = (await start(s.refreshToken)).body.orderId;
    await notify(b, 75_000, 'expire');
    expect(repo.checkouts.get(b)?.status).toBe('expired');
    expect((await accountOf()).paidUntil).toBeNull();
  });

  it('the return check asks Midtrans when the notification is late, and only for the owner', async () => {
    const s = await signIn();
    const other = await signIn('budi@warung.id');
    const { orderId } = (await start(s.refreshToken)).body;
    expect((await call('GET', `/api/billing/checkout/${orderId}`, undefined, other.refreshToken)).status).toBe(404);
    expect((await call('GET', `/api/billing/checkout/${orderId}`, undefined, s.refreshToken)).body).toMatchObject({ status: 'pending' });
    remote.set(orderId, { transactionStatus: 'settlement', fraudStatus: null, grossAmount: 75_000, paymentType: 'gopay' });
    const r = (await call('GET', `/api/billing/checkout/${orderId}`, undefined, s.refreshToken)).body as { status: string; until: number };
    expect(r).toMatchObject({ status: 'paid', until: T0 + 14 * DAY_MS + 30 * DAY_MS });
    expect((await repo.listPayments({ limit: 10 }))[0]).toMatchObject({ method: 'ewallet', note: 'Midtrans · gopay' });
    await notify(orderId, 75_000, 'settlement'); // the late notification changes nothing
    expect((await accountOf()).paidUntil).toBe(T0 + 44 * DAY_MS);
  });

  it('a second paid plan stacks after the first', async () => {
    const s = await signIn();
    const a = (await start(s.refreshToken)).body.orderId;
    await notify(a, 75_000, 'settlement');
    const b = (await start(s.refreshToken, 'semester')).body.orderId;
    await notify(b, 390_000, 'settlement');
    expect((await accountOf()).paidUntil).toBe(T0 + (14 + 30 + 180) * DAY_MS);
  });

  it('limits new checkouts per hour', async () => {
    const s = await signIn();
    for (let i = 0; i < 10; i++) {
      await start(s.refreshToken, i % 2 ? 'semester' : 'yearly');
      const last = [...repo.checkouts.values()].at(-1)!;
      await notify(last.orderId, last.amount, 'cancel');
    }
    expect((await start(s.refreshToken)).status).toBe(429);
  });

  it('GET on the notification URL says whether a key is loaded', async () => {
    expect((await call('GET', '/api/billing/midtrans/notify')).body).toEqual({ notificationUrl: true, midtrans: 'sandbox' });
    deps.midtrans = null;
    expect((await call('GET', '/api/billing/midtrans/notify')).body).toEqual({ notificationUrl: true, midtrans: 'off' });
  });

  it('maps payment types and detects sandbox keys', () => {
    expect([paymentKind('qris'), paymentKind('shopeepay'), paymentKind('bank_transfer'), paymentKind('credit_card'), paymentKind(null)]).toEqual(['qris', 'ewallet', 'transfer', 'other', 'other']);
    expect(isProductionKey('SB-Mid-server-abc')).toBe(false);
    expect(isProductionKey('Mid-server-abc')).toBe(true);
    expect(isProduction('Mid-server-abc', 'sandbox')).toBe(false);
    expect(isProduction('SB-Mid-server-abc', 'production')).toBe(true);
    expect(isProduction('Mid-server-abc', undefined)).toBe(true);
  });
});

const HOUR = 3_600_000;
