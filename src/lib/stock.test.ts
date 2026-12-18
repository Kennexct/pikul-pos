import { describe, expect, it } from 'vitest';
import type { OrderItem, Product, StockMove, VariantGroup } from '../types';
import { applyMove, countedUnit, EMPTY_STATE, fromBase, isOutOfStock, lowState, portionsLeft, recipeCost, recipeOf, replay, saleNeeds, toBase, unitCostOf } from './stock';

const move = (id: string, createdAt: string, qty: number, unitCost?: number): StockMove => ({
  id,
  storeId: 's',
  createdAt,
  updatedAt: createdAt,
  stockItemId: 'beras',
  qty,
  kind: qty > 0 ? 'in' : 'sale',
  ...(unitCost === undefined ? {} : { unitCost }),
  value: 0,
  note: '',
  businessDate: '2026-12-18',
  actorId: 'o',
});

const product = (over: Partial<Product> = {}): Product => ({
  id: 'p',
  storeId: 's',
  createdAt: '',
  updatedAt: '',
  categoryId: null,
  name: 'Nasi goreng',
  basePrice: 18_000,
  isActive: true,
  sortOrder: 0,
  variantGroupIds: [],
  modePrices: {},
  recipe: [
    { stockItemId: 'beras', qty: 150 },
    { stockItemId: 'telur', qty: 1 },
  ],
  ...over,
});
const groups: VariantGroup[] = [
  { id: 'g', storeId: 's', createdAt: '', updatedAt: '', name: 'Tambahan', isRequired: false, selectType: 'multi', min: 0, max: 2, options: [{ id: 'o-telur', name: 'Telur', priceDelta: 4000, sortOrder: 0, recipe: [{ stockItemId: 'telur', qty: 1 }] }] },
];
const levels = new Map([
  ['beras', { onHand: 1000, avgCost: 14, isStocked: true }],
  ['telur', { onHand: 2, avgCost: 2200, isStocked: true }],
]);

describe('units', () => {
  it('converts display units to base units and back', () => {
    expect(toBase(1.5, 'kg')).toBe(1500);
    expect(toBase(0.25, 'l')).toBe(250);
    expect(fromBase(350, 'kg')).toBe(0.35);
    expect(countedUnit('kg')).toEqual({ unit: 'kg', perSale: 1000 });
    expect(countedUnit('ons')).toEqual({ unit: 'kg', perSale: 100 });
    expect(countedUnit('m')).toBeNull();
  });
});

describe('moving average (ADR-041)', () => {
  it('blends incoming costs, keeps it on the way out, resets after running out', () => {
    let s = applyMove(EMPTY_STATE, { qty: 1000, unitCost: 12 });
    s = applyMove(s, { qty: 1000, unitCost: 16 });
    expect(s).toEqual({ onHand: 2000, avgCost: 14, isStocked: true });
    s = applyMove(s, { qty: -2500, unitCost: 14 });
    expect(s.onHand).toBe(-500);
    expect(s.avgCost).toBe(14);
    s = applyMove(s, { qty: 1000, unitCost: 20 });
    expect(s).toEqual({ onHand: 500, avgCost: 20, isStocked: true });
  });
  it('gives every device the same result whatever order the moves arrived in', () => {
    const moves = [move('b', '2026-12-18T02:00:00Z', 500, 18), move('a', '2026-12-18T01:00:00Z', 500, 10), move('c', '2026-12-18T02:00:00Z', -200)];
    expect(replay(moves)).toEqual(replay([...moves].reverse()));
    expect(replay(moves)).toEqual({ onHand: 800, avgCost: 14, isStocked: true });
  });
  it('keeps small per-gram costs with decimals', () => {
    expect(applyMove(EMPTY_STATE, { qty: 3000, unitCost: 8000 / 3000 }).avgCost).toBe(2.6667);
  });
});

describe('recipes', () => {
  it('uses the variant recipe when it has one, else the product recipe, plus add-ons', () => {
    const p = product({ variants: [{ id: 'v', name: 'Jumbo', price: 25_000, sortOrder: 0, recipe: [{ stockItemId: 'beras', qty: 250 }] }, { id: 'w', name: 'Biasa', price: 18_000, sortOrder: 1 }] });
    expect(recipeOf(p, 'v', ['o-telur'], groups)).toEqual([
      { stockItemId: 'beras', qty: 250 },
      { stockItemId: 'telur', qty: 1 },
    ]);
    expect(recipeOf(p, 'w', [], groups)).toEqual(p.recipe);
    expect(recipeOf(product({ recipe: undefined }), undefined, [], groups)).toEqual([]);
  });
  it('costs a portion from average costs, rounding only the money total', () => {
    expect(recipeCost(product().recipe!, levels)).toBe(4300);
    expect(unitCostOf(product().recipe!, levels, 3000)).toBe(4300);
    expect(unitCostOf(product().recipe!, new Map(), 3000)).toBe(3000);
    expect(unitCostOf([], levels, 3000)).toBe(3000);
  });
  it('adds up what an order takes, by quantity (measured quantities too)', () => {
    const item = (over: Partial<OrderItem>): OrderItem => ({ id: 'i', productId: 'p', nameSnapshot: '', unitPrice: 0, qty: 1, options: [], discount: null, note: '', ...over });
    const taken = saleNeeds([item({ qty: 2 }), item({ qty: 1, options: [{ groupId: 'g', optionId: 'o-telur', name: 'Telur', priceDelta: 4000 }] })], new Map([['p', product()]]), groups);
    expect(Object.fromEntries(taken)).toEqual({ beras: 450, telur: 4 });
  });
});

describe('Habis by stock', () => {
  it('is out when a stocked item is at zero; never-stocked items do not count', () => {
    const lines = product().recipe!;
    expect(isOutOfStock(lines, levels)).toBe(false);
    expect(isOutOfStock(lines, new Map([['telur', { onHand: 0, avgCost: 0, isStocked: true }]]))).toBe(true);
    expect(isOutOfStock(lines, new Map([['telur', { onHand: 0, avgCost: 0, isStocked: false }]]))).toBe(false);
    expect(portionsLeft(lines, levels)).toBe(2);
    expect(portionsLeft(lines, new Map())).toBeNull();
  });
  it('labels items for the Stok page', () => {
    expect(lowState({ minQty: 500 }, { onHand: 400, isStocked: true })).toBe('low');
    expect(lowState({ minQty: 0 }, { onHand: 400, isStocked: true })).toBe('ok');
    expect(lowState({ minQty: 0 }, { onHand: -2, isStocked: true })).toBe('out');
    expect(lowState({ minQty: 10 }, undefined)).toBe('none');
  });
});
