import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { localDb } from '../db/localDb';
import type { OrderItem, Product, StockItem, Store } from '../types';
import { ensureLocalStore } from './bootstrap';
import { completeOrder } from './orders';
import { refundOrder, voidOrder } from './refunds';
import { canChangeStock, saveOpname, stockIn, type StockContext } from './stock';
import { ensureLevels, levelsMap, rebuildLevels } from './stockLevels';
import { applyRemote } from './sync';

const T = '2026-12-18T03:00:00.000Z';
const stockItem = (id: string, unit: StockItem['unit'], kind: StockItem['kind'] = 'ingredient'): StockItem => ({ id, storeId: '', createdAt: T, updatedAt: T, name: id, kind, unit, displayUnit: unit, minQty: 0, isActive: true });

async function setup() {
  const { store, owner } = await ensureLocalStore();
  const items = [stockItem('beras', 'g'), stockItem('telur', 'pcs'), stockItem('teh', 'pcs', 'product')].map((i) => ({ ...i, storeId: store.id }));
  await localDb.stockItems.bulkPut(items);
  const base = { storeId: store.id, createdAt: T, updatedAt: T, categoryId: null, isActive: true, sortOrder: 0, variantGroupIds: [], modePrices: {} };
  const products: Product[] = [
    { ...base, id: 'nasgor', name: 'Nasi goreng', basePrice: 18_000, costPrice: 3000, recipe: [{ stockItemId: 'beras', qty: 150 }, { stockItemId: 'telur', qty: 1 }] },
    { ...base, id: 'esteh', name: 'Es teh botol', basePrice: 5000, recipe: [{ stockItemId: 'teh', qty: 1 }] },
  ];
  await localDb.products.bulkPut(products);
  const salesMode = (await localDb.salesModes.where('storeId').equals(store.id).toArray()).find((m) => m.isDefault)!;
  const cash = (await localDb.paymentMethods.where('storeId').equals(store.id).toArray()).find((m) => m.type === 'cash')!;
  const ctx: StockContext = { store, actorId: owner.id, access: { kind: 'open' } };
  const sell = (items: OrderItem[]) =>
    completeOrder({ openOrderId: null, items, orderDiscount: null, customerId: null, label: '' }, { store, salesMode, cashierId: owner.id }, { method: cash, amount: 0, cashReceived: 1_000_000 });
  return { store, owner, ctx, sell };
}
const line = (productId: string, qty: number, id = productId): OrderItem => ({ id, productId, nameSnapshot: productId, unitPrice: 1000, qty, options: [], discount: null, note: '' });
const onHand = async (store: Store) => Object.fromEntries([...(await levelsMap(store.id))].map(([id, l]) => [id, l.onHand]));

beforeEach(async () => {
  await localDb.delete();
  await localDb.open();
});

describe('stock in and sales (ADR-041)', () => {
  it('takes recipe stock with the sale, in the same save, and prices HPP from the average cost', async () => {
    const { store, ctx, sell } = await setup();
    await stockIn({ stockItemId: 'beras', qty: 5000, totalCost: 70_000, note: '' }, ctx, 'initial');
    await stockIn({ stockItemId: 'telur', qty: 30, totalCost: 66_000, note: '' }, ctx);
    const order = await sell([line('nasgor', 2)]);
    expect(order.items[0]!.unitCost).toBe(150 * 14 + 2200);
    expect(await onHand(store)).toEqual({ beras: 4700, telur: 28 });
    const moves = await localDb.stockMoves.where('refId').equals(order.id).toArray();
    expect(moves.map((m) => [m.kind, m.qty, m.value]).sort()).toEqual([
      ['sale', -2, -4400],
      ['sale', -300, -4200],
    ]);
    const queued = await localDb.outbox.where('table').equals('stockMoves').count();
    expect(queued).toBe(4);
  });
  it('keeps the typed cost price when nothing in the recipe has a cost yet, and still sells at zero stock', async () => {
    const { store, sell } = await setup();
    const order = await sell([{ ...line('nasgor', 1), unitCost: 3000 }]);
    expect(order.items[0]!.unitCost).toBe(3000);
    expect(await onHand(store)).toEqual({ beras: -150, telur: -1 });
  });
  it('void puts everything back; a refund only when asked, for the refunded quantity', async () => {
    const { store, ctx, sell } = await setup();
    await stockIn({ stockItemId: 'teh', qty: 10, totalCost: 35_000, note: '' }, ctx);
    const a = await sell([line('esteh', 3)]);
    await voidOrder(a.id, { code: 'wrong_input', note: '' }, ctx);
    expect((await onHand(store)).teh).toBe(10);
    const b = await sell([line('esteh', 4)]);
    await refundOrder(b.id, [{ orderItemId: 'esteh', qty: 1 }], { code: 'customer_cancel', note: '' }, ctx, true);
    expect((await onHand(store)).teh).toBe(7);
    const c = await sell([line('esteh', 2)]);
    await refundOrder(c.id, [{ orderItemId: 'esteh', qty: 2 }], { code: 'customer_cancel', note: '' }, ctx, false);
    expect((await onHand(store)).teh).toBe(5);
  });
});

describe('opname and permission', () => {
  it('writes the differences only, with one audit event; staff need the owner PIN by default', async () => {
    const { store, ctx } = await setup();
    await stockIn({ stockItemId: 'beras', qty: 1000, totalCost: 14_000, note: '' }, ctx);
    await stockIn({ stockItemId: 'telur', qty: 10, totalCost: 22_000, note: '' }, ctx);
    const changed = await saveOpname([{ stockItemId: 'beras', counted: 900 }, { stockItemId: 'telur', counted: 10 }], 'Hitung ulang', '', ctx);
    expect(changed).toBe(1);
    expect(await onHand(store)).toEqual({ beras: 900, telur: 10 });
    expect((await localDb.auditEvents.where('entityId').equals((await localDb.stockMoves.filter((m) => m.kind === 'opname').first())!.refId!).first())?.action).toBe('opname');
    const locked = { ...ctx, access: { kind: 'locked' } as const };
    expect(canChangeStock(store, locked.access)).toBe(false);
    await expect(stockIn({ stockItemId: 'beras', qty: 1, note: '' }, locked)).rejects.toThrow(/PIN/);
    expect(canChangeStock({ ...store, settings: { ...store.settings, stockPermission: 'cashier' } }, locked.access)).toBe(true);
  });
});

describe('levels cache', () => {
  it('rebuilds from the moves after a pull and when the cache is empty', async () => {
    const { store, ctx } = await setup();
    await stockIn({ stockItemId: 'beras', qty: 1000, totalCost: 10_000, note: '' }, ctx);
    const remote = { id: 'm-remote', storeId: store.id, createdAt: '2027-01-01T00:00:00.000Z', updatedAt: '2027-01-01T00:00:00.000Z', stockItemId: 'beras', qty: -400, kind: 'sale', value: -4000, note: '', businessDate: '2026-12-31', actorId: 'x' };
    await applyRemote([{ table: 'stockMoves', id: remote.id, data: remote }]);
    expect((await onHand(store)).beras).toBe(600);
    await localDb.stockLevels.clear();
    await ensureLevels();
    expect((await onHand(store)).beras).toBe(600);
    await rebuildLevels(['nothing']);
    expect((await localDb.stockLevels.get('beras'))?.avgCost).toBe(10);
  });
});
