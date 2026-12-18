import type { BusinessDate, Id, Rupiah, SyncMeta } from './index';

/** Base unit a stock item is counted in (ADR-041); the display unit may be kg or l. */
export type StockUnit = 'g' | 'ml' | 'pcs';
export type StockDisplayUnit = 'g' | 'kg' | 'ml' | 'l' | 'pcs';

/** "Bahan" or a product that counts itself (ADR-041). Definition only: quantity and cost come from the moves. */
export interface StockItem extends SyncMeta {
  name: string;
  kind: 'ingredient' | 'product';
  unit: StockUnit;
  displayUnit: StockDisplayUnit;
  /** "Menipis" at or below this, in base units. 0 = no warning. */
  minQty: number;
  productId?: Id;
  variantId?: Id;
  isActive: boolean;
}

export const STOCK_MOVE_KINDS = ['initial', 'in', 'sale', 'void', 'refund', 'opname'] as const;
export type StockMoveKind = (typeof STOCK_MOVE_KINDS)[number];

/** One change of stock. Append-only, never edited (ADR-041). */
export interface StockMove extends SyncMeta {
  stockItemId: Id;
  /** Base units, + in / − out. */
  qty: number;
  kind: StockMoveKind;
  /** Rupiah per base unit, on moves that bring stock in at a known cost. */
  unitCost?: number;
  /** Whole Rupiah: qty × cost at that moment. */
  value: Rupiah;
  refId?: Id;
  reason?: string;
  note: string;
  businessDate: BusinessDate;
  actorId: Id;
}

/** Device-only cache of a stock item's state, rebuilt from the moves (ADR-041). */
export interface StockLevel {
  stockItemId: Id;
  storeId: Id;
  onHand: number;
  avgCost: number;
  /** False until a move brought stock in: such items never show Habis. */
  isStocked: boolean;
}
