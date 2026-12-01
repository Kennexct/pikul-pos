import 'fake-indexeddb/auto';
import { exportJWK, generateKeyPair } from 'jose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryRepo } from '../../server/memoryRepo';
import { passSigner } from '../../server/pass';
import { route } from '../../server/router';
import { signUpOrIn } from '../../server/testSignup';
import type { Deps } from '../../server/types';
import { localDb } from '../db/localDb';
import { MAX_AGE_MS, MAX_QUEUED, recordCampaignEvent, sendCampaignEvents } from './campaignEvents';

/** ADR-037: pop-up events wait in IndexedDB (offline-first) and go to the server in batches, never twice. */

vi.mock('./account', async (importOriginal) => ({ ...(await importOriginal<typeof import('./account')>()), BILLING_ENABLED: true }));

const storage = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, v),
  removeItem: (k: string) => void storage.delete(k),
  clear: () => storage.clear(),
  key: () => null,
  length: 0,
} as Storage;

const CAMPAIGN = '11111111-1111-4111-8111-111111111111';
let now = Date.now();
let repo: ReturnType<typeof memoryRepo>;
let online = true;

beforeEach(async () => {
  await localDb.delete();
  await localDb.open();
  storage.clear();
  now = Date.now();
  online = true;
  Object.defineProperty(globalThis.navigator, 'onLine', { configurable: true, get: () => online });
  const kp = await generateKeyPair('ES256', { extractable: true });
  repo = memoryRepo();
  repo.campaigns.set(CAMPAIGN, {
    id: CAMPAIGN, name: 'c', title: 't', body: '', imageUrl: null, linkUrl: null, ctaLabel: '', showOnLanding: false, showInApp: true, showOnRegister: true,
    startsAt: now - 90 * 86_400_000, endsAt: now + 86_400_000, enabled: true, archived: false, planId: null, promoAmount: null, createdAt: now, updatedAt: now,
  });
  const deps: Deps = { repo, mailer: { sendLoginCode: async () => undefined }, signer: await passSigner({ ...(await exportJWK(kp.privateKey)), kid: 't' }), google: null, now: () => now, appOrigin: 'https://pikul.test', adminPassword: null, emailEnabled: false };
  storage.set('kk.refresh', ((await signUpOrIn(deps, 'siti@warung.id')).body as { refreshToken: string }).refreshToken);
  globalThis.fetch = (async (input: string, init?: RequestInit) => {
    if (!online) throw new TypeError('offline');
    const url = new URL(input, 'https://pikul.test');
    const r = await route(deps, init?.method ?? 'GET', url.pathname, new Headers(init?.headers).get('Authorization'), typeof init?.body === 'string' ? init.body : '', { ip: '10.0.0.1', query: url.searchParams });
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as typeof fetch;
});

describe('campaign event queue (ADR-037)', () => {
  it('keeps events recorded offline and sends them once back online, with their original time', async () => {
    online = false;
    const shownAt = now - 3_600_000;
    await recordCampaignEvent(CAMPAIGN, 'register', 'impression', shownAt);
    expect(await sendCampaignEvents()).toBe(0);
    expect(await localDb.campaignEvents.count()).toBe(1);
    online = true;
    expect(await sendCampaignEvents()).toBe(1);
    expect(await localDb.campaignEvents.count()).toBe(0);
    const [stored] = [...repo.campaignEvents.values()];
    expect(stored).toMatchObject({ surface: 'register', kind: 'impression', at: shownAt });
    expect(stored?.accountId).toBeTruthy();
  });

  it('keeps at most the newest events and drops ones too old to count', async () => {
    online = false;
    for (let i = 0; i < MAX_QUEUED + 5; i++) await localDb.campaignEvents.put({ id: `00000000-0000-7000-8000-${String(i).padStart(12, '0')}`, campaignId: CAMPAIGN, surface: 'app', kind: 'impression', at: now - i });
    await recordCampaignEvent(CAMPAIGN, 'app', 'click', now + 1);
    expect(await localDb.campaignEvents.count()).toBe(MAX_QUEUED);
    expect((await localDb.campaignEvents.toArray()).filter((e) => e.kind === 'click')).toHaveLength(1); // the oldest were dropped
    await localDb.campaignEvents.put({ id: '00000000-0000-7000-8000-999999999999', campaignId: CAMPAIGN, surface: 'app', kind: 'impression', at: now - MAX_AGE_MS - 1 });
    online = true;
    const sent = await sendCampaignEvents();
    expect(sent).toBe(MAX_QUEUED);
    expect(await localDb.campaignEvents.count()).toBe(0);
    expect(repo.campaignEvents.size).toBe(MAX_QUEUED);
  });

  it('does nothing without a signed-in account', async () => {
    storage.delete('kk.refresh');
    await recordCampaignEvent(CAMPAIGN, 'app', 'impression');
    expect(await sendCampaignEvents()).toBe(0);
    expect(await localDb.campaignEvents.count()).toBe(1);
  });
});
