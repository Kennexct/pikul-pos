import { describe, expect, it } from 'vitest';
import type { Product } from '../types';
import { countPriceChanges, matchingPromoPeriod, normalPriceError, priceDelta, promoPeriodDates, promoPriceError, promoToSave } from './priceDraft';

const product = (patch: Partial<Product> = {}): Product => ({
  id: 'p1', storeId: 's', createdAt: '', updatedAt: '', categoryId: null, name: 'Mie Ayam', basePrice: 13_000, isActive: true, sortOrder: 0,
  variantGroupIds: [], modePrices: { takeaway: 14_000 }, ...patch,
});
const kopi = product({
  name: 'Kopi',
  modePrices: {},
  variants: [
    { id: 'a', name: 'Americano', price: 18_000, sortOrder: 0 },
    { id: 'l', name: 'Latte', price: 25_000, sortOrder: 1 },
  ],
});

describe('priceDelta', () => {
  it('is null when unchanged or empty', () => {
    expect(priceDelta(18_000, 18_000)).toBeNull();
    expect(priceDelta(18_000, null)).toBeNull();
  });
  it('gives the amount and rounded percent', () => {
    expect(priceDelta(18_000, 20_000)).toEqual({ amount: 2_000, percent: 11 });
    expect(priceDelta(20_000, 15_000)).toEqual({ amount: -5_000, percent: -25 });
    expect(priceDelta(0, 5_000)).toEqual({ amount: 5_000, percent: null });
  });
});

describe('field errors', () => {
  it('flags a zero normal price', () => {
    expect(normalPriceError(0)).not.toBeNull();
    expect(normalPriceError(1)).toBeNull();
  });
  it('flags a promo at or above the normal price, not an empty one', () => {
    expect(promoPriceError(13_000, undefined)).toBeNull();
    expect(promoPriceError(13_000, 10_000)).toBeNull();
    expect(promoPriceError(13_000, 13_000)).not.toBeNull();
    expect(promoPriceError(13_000, 15_000)).not.toBeNull();
  });
});

describe('promoToSave', () => {
  it('drops a variant promo with no price at all', () => {
    expect(promoToSave({ ...kopi, promo: { variantPrices: {} } })).toBeUndefined();
    expect(promoToSave({ ...kopi, promo: { variantPrices: { l: 20_000, gone: 1 } } })).toEqual({ variantPrices: { l: 20_000 } });
  });
  it('keeps a product promo as typed', () => {
    expect(promoToSave(product({ promo: { price: 10_000 } }))).toEqual({ price: 10_000 });
    expect(promoToSave(product())).toBeUndefined();
  });
});

describe('countPriceChanges', () => {
  it('is 0 for an untouched draft', () => {
    expect(countPriceChanges(product(), product())).toBe(0);
    expect(countPriceChanges(kopi, kopi)).toBe(0);
  });
  it('counts the normal price, mode prices, promo price and promo dates', () => {
    const saved = product();
    expect(countPriceChanges(saved, product({ basePrice: 14_000 }))).toBe(1);
    expect(countPriceChanges(saved, product({ modePrices: {} }))).toBe(1);
    expect(countPriceChanges(saved, product({ promo: { price: 10_000 } }))).toBe(1);
    expect(countPriceChanges(saved, product({ promo: { price: 10_000, startsOn: '2026-12-02', endsOn: '2026-12-08' } }))).toBe(2);
    expect(countPriceChanges(product({ promo: { price: 10_000 } }), saved)).toBe(1);
  });
  it('counts each variant and each variant promo', () => {
    const draft: Product = { ...kopi, variants: kopi.variants?.map((v) => (v.id === 'a' ? { ...v, price: 20_000 } : v)), promo: { variantPrices: { l: 20_000 } } };
    expect(countPriceChanges(kopi, draft)).toBe(2);
    expect(countPriceChanges(kopi, { ...kopi, promo: { variantPrices: {} } })).toBe(0);
  });
});

describe('promo periods', () => {
  it('builds dates from today', () => {
    expect(promoPeriodDates('open', '2026-12-02')).toEqual({});
    expect(promoPeriodDates('today', '2026-12-02')).toEqual({ startsOn: '2026-12-02', endsOn: '2026-12-02' });
    expect(promoPeriodDates('week', '2026-12-30')).toEqual({ startsOn: '2026-12-30', endsOn: '2027-01-05' });
    expect(promoPeriodDates('month', '2028-02-10')).toEqual({ startsOn: '2028-02-10', endsOn: '2028-02-29' });
  });
  it('finds the matching period, or null for hand-picked dates', () => {
    expect(matchingPromoPeriod({}, '2026-12-02')).toBe('open');
    expect(matchingPromoPeriod({ startsOn: '2026-12-02', endsOn: '2026-12-08' }, '2026-12-02')).toBe('week');
    expect(matchingPromoPeriod({ startsOn: '2026-12-01', endsOn: '2026-12-08' }, '2026-12-02')).toBeNull();
  });
});
