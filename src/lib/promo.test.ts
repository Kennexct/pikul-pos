import { describe, expect, it } from 'vitest';
import type { Product, SalesMode } from '../types';
import { fromSalePrice, hasRunningPromo, isPromoRunning, normalizePromo, salePrice, savingPercent, validatePromo } from './promo';

const mode = (priceRule: SalesMode['priceRule'], markupPct = 0): SalesMode =>
  ({ id: `m-${priceRule}`, storeId: 's', createdAt: '', updatedAt: '', name: priceRule, isDefault: priceRule === 'none', isActive: true, priceRule, markupPct, sortOrder: 0 });
const dineIn = mode('none');
const takeaway = mode('mode_price');
const ojol = mode('markup', 20);

const product = (patch: Partial<Product> = {}): Product => ({
  id: 'p1', storeId: 's', createdAt: '', updatedAt: '', categoryId: null, name: 'Mie Ayam', basePrice: 13_000, isActive: true, sortOrder: 0,
  variantGroupIds: [], modePrices: { [takeaway.id]: 14_000 }, ...patch,
});

describe('isPromoRunning', () => {
  it('checks both dates inclusively, and an open end', () => {
    expect(isPromoRunning(undefined, '2026-12-01')).toBe(false);
    expect(isPromoRunning({ price: 1 }, '2026-12-01')).toBe(true);
    expect(isPromoRunning({ startsOn: '2026-12-01', endsOn: '2026-12-31' }, '2026-12-01')).toBe(true);
    expect(isPromoRunning({ startsOn: '2026-12-01', endsOn: '2026-12-31' }, '2026-12-31')).toBe(true);
    expect(isPromoRunning({ startsOn: '2026-12-01' }, '2026-11-30')).toBe(false);
    expect(isPromoRunning({ endsOn: '2026-12-31' }, '2027-01-01')).toBe(false);
  });
});

describe('salePrice', () => {
  const onPromo = product({ promo: { price: 10_000 } });
  it('is the normal price without a promo', () => {
    expect(salePrice(product(), undefined, dineIn, '2026-12-01')).toEqual({ price: 13_000 });
  });
  it('uses the promo price in the default mode and keeps the normal price', () => {
    expect(salePrice(onPromo, undefined, dineIn, '2026-12-01')).toEqual({ price: 10_000, promoFrom: 13_000 });
  });
  it('takes the same saving off a mode with its own price', () => {
    expect(salePrice(onPromo, undefined, takeaway, '2026-12-01')).toEqual({ price: 11_000, promoFrom: 14_000 });
  });
  it('adds a markup on top of the promo price', () => {
    expect(salePrice(onPromo, undefined, ojol, '2026-12-01')).toEqual({ price: 12_000, promoFrom: 15_600 });
  });
  it('ignores a promo outside its dates', () => {
    const later = product({ promo: { price: 10_000, startsOn: '2026-12-10' } });
    expect(salePrice(later, undefined, dineIn, '2026-12-01')).toEqual({ price: 13_000 });
    expect(hasRunningPromo(later, '2026-12-01')).toBe(false);
    expect(hasRunningPromo(later, '2026-12-10')).toBe(true);
  });
  it('prices variants on their own promo, and a tile shows the lowest', () => {
    const kopi = product({
      name: 'Kopi', basePrice: 12_000, modePrices: {},
      variants: [
        { id: 'v1', name: 'Americano', price: 12_000, sortOrder: 0 },
        { id: 'v2', name: 'Latte', price: 15_000, sortOrder: 1 },
      ],
      promo: { variantPrices: { v2: 11_000 } },
    });
    const latte = kopi.variants?.[1];
    expect(salePrice(kopi, latte, dineIn, '2026-12-01')).toEqual({ price: 11_000, promoFrom: 15_000 });
    expect(salePrice(kopi, kopi.variants?.[0], dineIn, '2026-12-01')).toEqual({ price: 12_000 });
    expect(fromSalePrice(kopi, dineIn, '2026-12-01')).toEqual({ price: 11_000, promoFrom: 12_000 });
  });
});

describe('validatePromo', () => {
  it('needs a price lower than normal and dates in order', () => {
    expect(validatePromo(product())).toBeNull();
    expect(validatePromo(product({ promo: {} }))).toMatch(/Isi harga promo/);
    expect(validatePromo(product({ promo: { price: 13_000 } }))).toMatch(/lebih rendah/);
    expect(validatePromo(product({ promo: { price: 10_000, startsOn: '2026-12-10', endsOn: '2026-12-01' } }))).toMatch(/sebelum tanggal mulai/);
    expect(validatePromo(product({ promo: { price: 10_000, startsOn: '2026-12-01', endsOn: '2026-12-01' } }))).toBeNull();
  });
  it('drops prices that no longer apply', () => {
    const p = product({ variants: [{ id: 'v1', name: 'A', price: 5_000, sortOrder: 0 }], promo: { price: 4_000, variantPrices: { v1: 4_000, gone: 1 } } });
    expect(normalizePromo(p).promo).toEqual({ variantPrices: { v1: 4_000 } });
    expect(savingPercent(13_000, 10_000)).toBe(23);
  });
});
