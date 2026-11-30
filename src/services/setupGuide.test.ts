import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { localDb } from '../db/localDb';
import { nowIso } from '../lib/id';
import type { OrderItem } from '../types';
import { ensureLocalStore } from './bootstrap';
import { completeOrder } from './orders';
import { guideKey, loadGuideFacts, readGuideMemory, updateGuideMemory, voidPracticeSale } from './setupGuide';

const items: OrderItem[] = [{ id: 'bakso', productId: 'p1', nameSnapshot: 'Bakso', unitPrice: 15_000, qty: 1, options: [], discount: null, note: '' }];

beforeEach(async () => {
  await localDb.delete();
  await localDb.open();
});

describe('setup guide data (ADR-032)', () => {
  it('reads a new store as not started, and remembers the guide per store', async () => {
    const { store } = await ensureLocalStore();
    const facts = await loadGuideFacts(store.id);
    expect(facts).toMatchObject({ productCount: 0, hasSale: false, hasOpenedRegister: false, usesQris: true, hasQrisImage: false });

    expect(await readGuideMemory(store.id)).toEqual({});
    await updateGuideMemory(store.id, { welcomedAt: '2026-11-30T10:00:00Z' });
    await updateGuideMemory(store.id, { closedAt: '2026-11-30T11:00:00Z' });
    expect(await readGuideMemory(store.id)).toEqual({ welcomedAt: '2026-11-30T10:00:00Z', closedAt: '2026-11-30T11:00:00Z' });
    await updateGuideMemory(store.id, { closedAt: null });
    expect(await readGuideMemory(store.id)).toEqual({ welcomedAt: '2026-11-30T10:00:00Z' });
    expect((await localDb.meta.get(guideKey('other')))?.value).toBeUndefined();
  });

  it('treats the old hidden "Langkah awal" banner as a closed guide', async () => {
    const { store } = await ensureLocalStore();
    await localDb.meta.put({ key: 'checklistDismissed', value: '2026-01-01T00:00:00Z' });
    expect((await readGuideMemory(store.id)).closedAt).toBe('2026-01-01T00:00:00Z');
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
