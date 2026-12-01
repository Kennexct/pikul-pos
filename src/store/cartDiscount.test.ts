import { beforeEach, describe, expect, it } from 'vitest';
import { useCartStore } from './useCartStore';

const add = (patch: Partial<Parameters<ReturnType<typeof useCartStore.getState>['addItem']>[0]> = {}) =>
  useCartStore.getState().addItem({ productId: 'p', name: 'Bakso', unitPrice: 15_000, options: [], ...patch });

beforeEach(() => useCartStore.getState().clear());

describe('cart lines with discounts and promo prices (ADR-035)', () => {
  it('does not add more units to a discounted line', () => {
    add();
    const first = useCartStore.getState().items[0];
    if (!first) throw new Error('no line');
    useCartStore.getState().setItemDiscount(first.id, { discountId: null, name: 'Gratis', type: 'percent', value: 100 });
    add();
    const items = useCartStore.getState().items;
    expect(items).toHaveLength(2);
    expect(items[1]).toMatchObject({ qty: 1, discount: null });
    add();
    expect(useCartStore.getState().items[1]?.qty).toBe(2);
  });

  it('keeps promo and normal-priced units apart and re-prices the promo with the mode', () => {
    add({ unitPrice: 10_000, promoFrom: 13_000 });
    add();
    expect(useCartStore.getState().items).toHaveLength(2);
    useCartStore.getState().repriceItems((item) => (item.promoFrom !== undefined ? { unitPrice: 11_000, promoFrom: 14_000 } : { unitPrice: 16_000 }));
    expect(useCartStore.getState().items.map((i) => [i.unitPrice, i.promoFrom])).toEqual([[11_000, 14_000], [16_000, undefined]]);
  });
});
