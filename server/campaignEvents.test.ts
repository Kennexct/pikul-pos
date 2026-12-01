import { exportJWK, generateKeyPair } from 'jose';
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryRepo } from './memoryRepo';
import { passSigner } from './pass';
import { route } from './router';
import { signUpOrIn } from './testSignup';
import type { CampaignOverview, CampaignStats } from './campaignStats';
import { DAY_MS, type Campaign, type Deps } from './types';

const T0 = Date.UTC(2026, 11, 1, 3); // 1 Dec 2026, 10:00 WIB
const PASSWORD = 'pikul-rahasia-123';
let now = T0;
let repo: ReturnType<typeof memoryRepo>;
let deps: Deps;
let n = 0;
const uuid = () => `00000000-0000-7000-8000-${String(++n).padStart(12, '0')}`;

const C1: Campaign = {
  id: '11111111-1111-4111-8111-111111111111', name: 'Akhir tahun', title: 'Promo', body: '', imageUrl: null, linkUrl: '/app/', ctaLabel: '',
  showOnLanding: true, showInApp: true, showOnRegister: true, startsAt: T0 - DAY_MS, endsAt: T0 + 30 * DAY_MS, enabled: true, archived: false,
  planId: 'yearly', promoAmount: 550_000, createdAt: T0 - 2 * DAY_MS, updatedAt: T0 - 2 * DAY_MS,
};

beforeEach(async () => {
  now = T0;
  n = 0;
  repo = memoryRepo();
  repo.campaigns.set(C1.id, structuredClone(C1));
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

const call = (method: string, path: string, body?: unknown, auth?: string, ip = '10.0.0.1') => {
  const [p, q] = path.split('?');
  return route(deps, method, p ?? path, auth ? `Bearer ${auth}` : null, body === undefined ? '' : JSON.stringify(body), { ip, query: new URLSearchParams(q ?? '') });
};
const admin = async () => ((await call('POST', '/api/admin/login', { password: PASSWORD })).body as { token: string }).token;
const signIn = async (email: string) => ((await signUpOrIn(deps, email)).body as { refreshToken: string }).refreshToken;
const ev = (over: Record<string, unknown> = {}) => ({ id: uuid(), campaignId: C1.id, surface: 'app', kind: 'impression', at: now, ...over });
const batch = (events: unknown[], over: Record<string, unknown> = {}) => ({ appVersion: '0.27.0', device: 'phone', events, ...over });
const VISITOR = 'visitor-abcdefghijk1';

describe('campaign event intake (ADR-037)', () => {
  it('stores app events with the account from the token, and ignores a resent batch', async () => {
    const token = await signIn('a@toko.id');
    const events = [ev(), ev({ kind: 'click' })];
    const res = await call('POST', '/api/campaign-events', batch(events), token);
    expect(res.body).toEqual({ ok: true, saved: 2, dropped: 0 });
    expect((await call('POST', '/api/campaign-events', batch(events), token)).body).toEqual({ ok: true, saved: 0, dropped: 0 });
    const stored = [...repo.campaignEvents.values()];
    expect(stored).toHaveLength(2);
    expect(stored.every((e) => e.accountId && e.device === 'phone' && e.visitorId === null)).toBe(true);
  });

  it('lets anonymous senders report only the landing page, with a visitor id', async () => {
    expect((await call('POST', '/api/campaign-events', batch([ev({ surface: 'landing' })]))).status).toBe(400); // no visitor id
    const res = await call('POST', '/api/campaign-events', batch([ev({ surface: 'landing' }), ev({ surface: 'app' })], { visitorId: VISITOR, device: 'desktop' }));
    expect(res.body).toEqual({ ok: true, saved: 1, dropped: 1 });
    expect([...repo.campaignEvents.values()][0]).toMatchObject({ accountId: null, visitorId: VISITOR, surface: 'landing' });
  });

  it('drops events outside the campaign dates, too old, from the future or for unknown campaigns', async () => {
    const token = await signIn('a@toko.id');
    const res = await call('POST', '/api/campaign-events', batch([
      ev({ at: C1.startsAt - 2 * DAY_MS }),
      ev({ at: now + DAY_MS }),
      ev({ campaignId: '22222222-2222-4222-8222-222222222222' }),
      ev({ kind: 'like' }),
      ev({ id: 'not-a-uuid' }),
      ev({ at: now - 60_000 }),
    ]), token);
    expect(res.body).toEqual({ ok: true, saved: 1, dropped: 5 });
  });

  it('refuses a bad token, a bad body and too many posts', async () => {
    expect((await call('POST', '/api/campaign-events', batch([ev()]), 'f'.repeat(64))).status).toBe(401);
    const token = await signIn('a@toko.id');
    expect((await call('POST', '/api/campaign-events', batch([ev()], { device: 'tv' }), token)).status).toBe(400);
    expect((await call('POST', '/api/campaign-events', batch([]), token)).status).toBe(400);
    const anon = batch(Array.from({ length: 21 }, () => ev({ surface: 'landing' })), { visitorId: VISITOR });
    expect((await call('POST', '/api/campaign-events', anon)).status).toBe(400);
    for (let i = 0; i < 300; i++) await call('POST', '/api/campaign-events', batch([ev({ surface: 'landing' })], { visitorId: VISITOR }), undefined, '10.9.9.9');
    expect((await call('POST', '/api/campaign-events', batch([ev({ surface: 'landing' })], { visitorId: VISITOR }), undefined, '10.9.9.9')).status).toBe(429);
  });
});

describe('campaign results for the console (ADR-037)', () => {
  it('counts views, reach, clicks, closes per day, placement and device, and the payment funnel', async () => {
    const a = await signIn('a@toko.id');
    const b = await signIn('b@toko.id');
    await call('POST', '/api/campaign-events', batch([ev(), ev({ surface: 'register' }), ev({ kind: 'click' })]), a);
    await call('POST', '/api/campaign-events', batch([ev({ surface: 'register', at: now + 60_000 }), ev({ surface: 'register', kind: 'dismiss', at: now + 61_000 })], { device: 'tablet' }), b);
    // A landing visitor clicks, then signs in on the same browser and pays the promo plan 3 days later.
    await call('POST', '/api/campaign-events', batch([ev({ surface: 'landing' }), ev({ surface: 'landing', kind: 'click' })], { visitorId: VISITOR, device: 'desktop' }));
    const c = await signIn('c@toko.id');
    await call('POST', '/api/campaign-events', batch([ev({ surface: 'app', at: now + 1000 })], { visitorId: VISITOR }), c);
    const cId = [...repo.accounts.values()].find((x) => x.email === 'c@toko.id')!.id;
    const aId = [...repo.accounts.values()].find((x) => x.email === 'a@toko.id')!.id;
    const base = { planName: 'Tahunan', days: 365, redirectUrl: '', paymentType: null, updatedAt: now };
    await repo.createCheckout({ ...base, orderId: 'PKL-1', accountId: cId, planId: 'yearly', amount: 550_000, status: 'paid', createdAt: now + 3 * DAY_MS });
    await repo.createCheckout({ ...base, orderId: 'PKL-2', accountId: aId, planId: 'yearly', amount: 550_000, status: 'pending', createdAt: now + DAY_MS });
    await repo.createCheckout({ ...base, orderId: 'PKL-3', accountId: aId, planId: 'yearly', amount: 550_000, status: 'paid', createdAt: now + 9 * DAY_MS }); // after 7 days
    now += 10 * DAY_MS;

    const token = await admin();
    const res = await call('GET', `/api/admin/campaigns/${C1.id}/stats`, undefined, token);
    expect(res.status).toBe(200);
    const s = (res.body as { stats: CampaignStats }).stats;
    expect(s.span).toEqual({ from: '2026-11-30', to: '2026-12-11' });
    expect(s.totals).toMatchObject({ impressions: 5, clicks: 2, dismisses: 1, reach: 4, clickers: 2 });
    expect(s.totals.funnel).toEqual({ started: 2, paid: 1, paidCount: 1, revenue: 550_000 });
    expect(s.daily.find((d) => d.date === '2026-12-01')).toEqual({ date: '2026-12-01', impressions: 5, clicks: 2, dismisses: 1 });
    expect(s.surfaces.map((x) => [x.surface, x.impressions, x.reach])).toEqual([['landing', 1, 1], ['app', 2, 2], ['register', 2, 2]]);
    expect(s.devices.map((x) => [x.device, x.impressions])).toEqual([['phone', 3], ['tablet', 1], ['desktop', 1]]);
    expect(JSON.stringify(res.body)).not.toMatch(/@toko\.id|PKL-|visitor-/);

    const csv = await call('GET', `/api/admin/campaigns/${C1.id}/stats?format=csv&from=2026-12-01&to=2026-12-02`, undefined, token);
    expect(csv.text?.content).toContain('Tanggal,Tayangan,Klik,Ditutup\r\n2026-12-01,5,2,1\r\n2026-12-02,0,0,0');

    const ov = await call('GET', '/api/admin/campaigns/stats?days=30', undefined, token);
    const o = ov.body as CampaignOverview;
    expect(o.totals).toMatchObject({ impressions: 5, clicks: 2, paid: 1, revenue: 550_000 });
    expect(o.previous.impressions).toBe(0);
    expect(o.campaigns[C1.id]?.daily).toHaveLength(30);
    expect((await call('GET', '/api/admin/campaigns/stats?days=12', undefined, token)).status).toBe(400);
    expect((await call('GET', `/api/admin/campaigns/${C1.id}/stats`)).status).toBe(401);
  });
});
