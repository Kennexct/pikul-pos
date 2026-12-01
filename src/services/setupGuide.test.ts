import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { localDb } from '../db/localDb';
import { nowIso } from '../lib/id';
import type { OrderItem } from '../types';
import { ensureLocalStore } from './bootstrap';
import { completeOrder } from './orders';
import { guideKey, loadGuideFacts, markTutorialStarted, readGuideMemory, voidPracticeSale } from './setupGuide';

const items: OrderItem[] = [{ id: 'bakso', productId: 'p1', nameSnapshot: 'Bakso', unitPrice: 15_000, qty: 1, options: [], discount: null, note: '' }];

beforeEach(async () => {
  await localDb.delete();
  await localDb.open();
});

describe('first-run tutorial data (ADR-034)', () => {
  it('reads a new store as not started, and remembers the tutorial per store', async () => {
    const { store } = await ensureLocalStore();
    const facts = await loadGuideFacts(store.id);
    expect(facts).toMatchObject({ productCount: 0, hasSale: false, hasOpenedRegister: false, usesQris: true, hasQrisImage: false, isMadeHere: true });

    expect(await readGuideMemory(store.id)).toEqual({});
    await markTutorialStarted(store.id);
    expect((await readGuideMemory(store.id)).startedAt).toEqual(expect.any(String));
    expect((await localDb.meta.get(guideKey('other')))?.value).toBeUndefined();
  });

  it('counts a merchant who saw the earlier welcome sheet as started', async () => {
    const { store } = await ensureLocalStore();
    await localDb.meta.put({ key: guideKey(store.id), value: JSON.stringify({ welcomedAt: '2026-11-30T10:00:00Z' }) });
    expect(await readGuideMemory(store.id)).toEqual({ startedAt: '2026-11-30T10:00:00Z' });
  });

  it('voids the practice sale through the normal void path, so the step stays done', async () => {
    const { store, owner } = await ensureLocalStore();
    const since = nowIso();
    const salesMode = (await localDb.salesModes.where('storeId').equals(store.id).toArray()).find((m) => m.isDefault);
    const cash = (await localDb.paymentMethods.where('storeId').equals(store.id).toArray()).find((m) => m.type === 'cash');
    if (!salesMode || !cash) throw new Error('seed missing');
    const order = await completeOrder(
      { openOrderId: null, items, orderDiscount: null, customerId: null, label: '' },
      { store, salesMode, cashierId: owner.id },
      { method: cash, amount: 15_000, cashReceived: 15_000 },
    );

    expect(await voidPracticeSale(store, since, owner.id, { kind: 'open' })).toBe(order.receiptNo);
    expect((await localDb.orders.get(order.id))?.status).toBe('void');
    const refund = await localDb.refunds.where('orderId').equals(order.id).first();
    expect(refund).toMatchObject({ kind: 'void', reasonNote: 'Latihan' });
    expect((await loadGuideFacts(store.id)).hasSale).toBe(true);
    await expect(voidPracticeSale(store, since, owner.id, { kind: 'open' })).rejects.toThrow(/tidak ditemukan/);
  });
});
