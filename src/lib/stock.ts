import { DATE_LOCALE } from '../i18n';
import type { Id, OrderItem, Product, RecipeLine, SaleUnit, StockDisplayUnit, StockItem, StockLevel, StockMove, StockUnit, VariantGroup } from '../types';

/**
 * Stock rules (ADR-041). Pure: quantities are derived from append-only moves, never stored as a number that
 * two devices could overwrite. Quantities are in base units (g, ml, pcs); costs in Rupiah per base unit.
 */

const QTY_DECIMALS = 10_000;
const COST_DECIMALS = 10_000;
export const roundQty = (n: number) => Math.round(n * QTY_DECIMALS) / QTY_DECIMALS;
export const roundCost = (n: number) => Math.round(n * COST_DECIMALS) / COST_DECIMALS;

const FACTOR: Record<StockDisplayUnit, number> = { g: 1, kg: 1000, ml: 1, l: 1000, pcs: 1 };
const BASE_OF: Record<StockDisplayUnit, StockUnit> = { g: 'g', kg: 'g', ml: 'ml', l: 'ml', pcs: 'pcs' };
/** Units a quantity of this base unit may be typed in. */
export const UNITS_OF: Record<StockUnit, readonly StockDisplayUnit[]> = { g: ['g', 'kg'], ml: ['ml', 'l'], pcs: ['pcs'] };

export const baseUnitOf = (u: StockDisplayUnit): StockUnit => BASE_OF[u];
export const toBase = (qty: number, unit: StockDisplayUnit) => roundQty(qty * FACTOR[unit]);
export const fromBase = (qty: number, unit: StockDisplayUnit) => roundQty(qty / FACTOR[unit]);

/** A product that counts itself: one sale unit takes this much of its stock item (kg sold → 1000 g). Null = cannot count. */
export function countedUnit(saleUnit: SaleUnit | undefined): { unit: StockDisplayUnit; perSale: number } | null {
  switch (saleUnit ?? 'pcs') {
    case 'pcs':
      return { unit: 'pcs', perSale: 1 };
    case 'kg':
      return { unit: 'kg', perSale: 1000 };
    case 'ons':
      return { unit: 'kg', perSale: 100 };
    case 'g':
      return { unit: 'g', perSale: 1 };
    case 'l':
      return { unit: 'l', perSale: 1000 };
    default:
      return null;
  }
}

/** Moves in the one order every device uses, so the moving average comes out the same everywhere. */
export const byMoveOrder = (a: StockMove, b: StockMove) => (a.createdAt === b.createdAt ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : a.createdAt < b.createdAt ? -1 : 1);

export interface ItemState {
  onHand: number;
  avgCost: number;
  isStocked: boolean;
}
export const EMPTY_STATE: ItemState = { onHand: 0, avgCost: 0, isStocked: false };

/** Applies one move: incoming moves with a cost blend into the moving average; others keep it. */
export function applyMove(s: ItemState, m: Pick<StockMove, 'qty' | 'unitCost'>): ItemState {
  const onHand = roundQty(s.onHand + m.qty);
  const isStocked = s.isStocked || m.qty > 0;
  if (m.qty <= 0 || m.unitCost === undefined) return { onHand, avgCost: s.avgCost, isStocked };
  const avgCost = s.onHand <= 0 ? m.unitCost : (s.onHand * s.avgCost + m.qty * m.unitCost) / (s.onHand + m.qty);
  return { onHand, avgCost: roundCost(avgCost), isStocked };
}

/** Replays every move of one item. */
export function replay(moves: readonly StockMove[]): ItemState {
  return [...moves].sort(byMoveOrder).reduce(applyMove, EMPTY_STATE);
}

/** Recipe of one sold line: the variant's own recipe or the product's, plus each chosen add-on's. Empty = not tracked. */
export function recipeOf(product: Product, variantId: Id | undefined, optionIds: readonly Id[], groups: readonly VariantGroup[]): RecipeLine[] {
  const variant = variantId ? product.variants?.find((v) => v.id === variantId) : undefined;
  const base = variant?.recipe ?? product.recipe ?? [];
  const extra = groups.flatMap((g) => g.options.filter((o) => optionIds.includes(o.id)).flatMap((o) => o.recipe ?? []));
  return [...base, ...extra];
}

/** Sums lines per stock item, multiplied by the quantity sold. */
export function needs(lines: readonly RecipeLine[], times = 1): Map<Id, number> {
  const out = new Map<Id, number>();
  for (const l of lines) out.set(l.stockItemId, roundQty((out.get(l.stockItemId) ?? 0) + l.qty * times));
  return out;
}

type Levels = ReadonlyMap<Id, Pick<StockLevel, 'onHand' | 'avgCost' | 'isStocked'>>;

/** Cost of one unit from its recipe, unrounded. Items never stocked cost 0. */
export function recipeCost(lines: readonly RecipeLine[], levels: Levels): number {
  return lines.reduce((sum, l) => sum + l.qty * (levels.get(l.stockItemId)?.avgCost ?? 0), 0);
}

/** HPP of one unit (ADR-041): from the recipe when it gives a cost, else the typed cost price (ADR-007). */
export function unitCostOf(lines: readonly RecipeLine[], levels: Levels, typedCost: number | undefined): number | undefined {
  if (lines.length === 0) return typedCost;
  const cost = Math.round(recipeCost(lines, levels));
  return cost > 0 || typedCost === undefined ? cost : typedCost;
}

/** Habis by stock: some item of the recipe was stocked once and is now at or below zero. */
export function isOutOfStock(lines: readonly RecipeLine[], levels: Levels, active?: ReadonlySet<Id>): boolean {
  return lines.some((l) => {
    if (active && !active.has(l.stockItemId)) return false;
    const lv = levels.get(l.stockItemId);
    return Boolean(lv?.isStocked && lv.onHand <= 0);
  });
}

/** Portions that can still be made (lowest over the stocked items), or null when nothing in the recipe is stocked. */
export function portionsLeft(lines: readonly RecipeLine[], levels: Levels): number | null {
  let best: number | null = null;
  for (const [id, qty] of needs(lines)) {
    const lv = levels.get(id);
    if (!lv?.isStocked || qty <= 0) continue;
    const n = Math.max(0, Math.floor(lv.onHand / qty + 1e-9));
    best = best === null ? n : Math.min(best, n);
  }
  return best;
}

export type LowState = 'ok' | 'low' | 'out' | 'none';
/** Badge of an item on the Stok page. */
export function lowState(item: Pick<StockItem, 'minQty'>, lv: Pick<StockLevel, 'onHand' | 'isStocked'> | undefined): LowState {
  if (!lv?.isStocked) return 'none';
  if (lv.onHand <= 0) return 'out';
  return item.minQty > 0 && lv.onHand <= item.minQty ? 'low' : 'ok';
}

/** Stock taken by one order's items: Map stock item → base units (positive). */
export function saleNeeds(items: readonly OrderItem[], products: ReadonlyMap<Id, Product>, groups: readonly VariantGroup[]): Map<Id, number> {
  const out = new Map<Id, number>();
  for (const item of items) {
    const product = products.get(item.productId);
    if (!product) continue;
    const lines = recipeOf(product, item.variantId, item.options.map((o) => o.optionId), groups);
    for (const [id, qty] of needs(lines, item.qty)) out.set(id, roundQty((out.get(id) ?? 0) + qty));
  }
  return out;
}

/** Value of a move in whole Rupiah. */
export const moveValue = (qty: number, cost: number) => Math.round(qty * cost);

const UNIT_SYMBOL: Record<StockDisplayUnit, string> = { g: 'g', kg: 'kg', ml: 'ml', l: 'L', pcs: 'pcs' };
export const unitSymbol = (u: StockDisplayUnit) => UNIT_SYMBOL[u];
const qtyFormat = new Intl.NumberFormat(DATE_LOCALE, { maximumFractionDigits: 3 });
/** "18,5 kg", "−2 pcs": a base quantity shown in the item's display unit. */
export const formatStockQty = (base: number, unit: StockDisplayUnit) => `${qtyFormat.format(fromBase(base, unit)).replace('-', '−')} ${UNIT_SYMBOL[unit]}`;
/** Reads "1,5" / "1.5"; null when not a number ≥ 0. */
export function parseStockQty(text: string): number | null {
  const cleaned = text.trim().replace(',', '.');
  if (cleaned === '' || !/^\d*\.?\d*$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? n : null;
}
