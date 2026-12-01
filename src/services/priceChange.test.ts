import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { localDb } from '../db/localDb';
import { OWNER_UNLOCK_MS } from '../constants';
import { ensureLocalStore } from './bootstrap';
import { seedSampleMenu } from '../test/sampleMenu';
import { canChangePrices, changePrices } from './priceChange';
import type { Product, Store } from '../types';

beforeEach(async () => {
  await localDb.delete();
  await localDb.open();
});

async function setup(): Promise<{ store: Store; product: Product }> {
  const { store } = await ensureLocalStore();
  await seedSampleMenu(store.id);
  const product = (await localDb.products.where('storeId').equals(store.id).toArray()).find((p) => !p.variants?.length);
  if (!product) throw new Error('seed missing');
  return { store, product };
}

describe('changePrices (ADR-036)', () => {
  it('asks for the owner PIN when the owner is locked, and accepts a fresh approval', async () => {
    const { store, product } = await setup();
    const now = new Date();
    expect(canChangePrices(store, { kind: 'locked' }, now)).toBe(false);
    expect(canChangePrices(store, { kind: 'open' }, now)).toBe(true);
    expect(canChangePrices(store, { kind: 'approved', ownerId: 'o', grantedAt: now.getTime() - OWNER_UNLOCK_MS - 1 }, now)).toBe(false);
    expect(canChangePrices({ ...store, settings: { ...store.settings, priceChangePermission: 'cashier' } }, { kind: 'locked' }, now)).toBe(true);

    const change = { basePrice: product.basePrice + 2_000, modePrices: product.modePrices };
    await expect(changePrices(product.id, change, { store, actorId: 'k', access: { kind: 'locked' } })).rejects.toThrow(/PIN pemilik/);
    expect((await localDb.products.get(product.id))?.basePrice).toBe(product.basePrice);

    await changePrices(product.id, change, { store, actorId: 'k', access: { kind: 'approved', ownerId: 'owner-1', grantedAt: Date.now() } });
    expect((await localDb.products.get(product.id))?.basePrice).toBe(product.basePrice + 2_000);
    const audit = (await localDb.auditEvents.toArray()).find((e) => e.action === 'price_change');
    expect(audit).toMatchObject({ entity: 'product', entityId: product.id, actorId: 'k' });
    expect(audit?.payload).toMatchObject({ approvedById: 'owner-1', before: { basePrice: product.basePrice }, after: { basePrice: product.basePrice + 2_000 } });
  });

  it('sets and clears a promo price, and refuses one that is not lower', async () => {
    const { store, product } = await setup();
    const ctx = { store, actorId: 'k', access: { kind: 'open' } as const };
    const base = { basePrice: product.basePrice, modePrices: product.modePrices };
    await changePrices(product.id, { ...base, promo: { price: product.basePrice - 1_000, endsOn: '2026-12-31' } }, ctx);
    expect((await localDb.products.get(product.id))?.promo).toEqual({ price: product.basePrice - 1_000, endsOn: '2026-12-31' });
    await expect(changePrices(product.id, { ...base, promo: { price: product.basePrice } }, ctx)).rejects.toThrow(/lebih rendah/);
    await changePrices(product.id, base, ctx);
    expect((await localDb.products.get(product.id))?.promo).toBeUndefined();
    expect((await localDb.auditEvents.toArray()).filter((e) => e.action === 'price_change')).toHaveLength(2);
  });
});
